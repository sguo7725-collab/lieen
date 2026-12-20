/* 1.48 账号：手机号 + 短信验证码 / 密码登录，待办跟着账号走，一个账号最多同时登 2 台设备。

   - 短信：阿里云「号码认证服务 · 短信认证」（SendSmsVerifyCode，系统赠送的签名和模板）。验证码由这里生成，
     只存它的哈希；5 分钟有效，最多试 5 次。密钥在管理后台「设置 → 短信验证码」里填，不进代码仓库。
   - 密码：至少 6 位，scrypt 加盐保存。
   - 登录凭证：每台设备一个随机 token（库里只存哈希）。第 3 台设备登录时，最久没用的那台被挤下线
     （它下次同步时收到 kicked，本机数据保留）。
   - 同步（/api/sync）：按条存（待办、历史、分组、完成记录、少量设置），每次写入账号的版本号 +1；
     设备带着自己上次的版本号来，推上自己的改动、拿回别人的改动。后到的写入为准，删除用标记同步。
   - Pro 跟着账号：登录时这台手机已有的 Pro 记到账号上；账号的其他设备登录时得到一份同源凭证（不占兑换码的台数），
     退出或被挤下线时收回；原来那份退款撤销时，跟着它发的也一起失效。 */
import crypto from 'node:crypto';

export const MAX_DEVICES = 2;
const CODE_TTL = 5 * 60e3, CODE_TRIES = 5, TICKET_TTL = 15 * 60e3;
const KINDS = new Set(['task', 'archive', 'group', 'log', 'meta']);

export function setupAccounts(ctx) {
  const { db, q, now, audit, limited, over, hashPw, checkPw, sha, getSetting, licence, newId, cleanDevice, cleanText, tx } = ctx;
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, created_at INTEGER NOT NULL,
      rev INTEGER NOT NULL DEFAULT 0, pro_lid TEXT, last_login INTEGER);
    CREATE TABLE IF NOT EXISTS acct_sessions (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL, device TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
      ended_at INTEGER, ended_why TEXT);
    CREATE TABLE IF NOT EXISTS sms_codes (
      phone TEXT NOT NULL, purpose TEXT NOT NULL, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (phone, purpose));
    CREATE TABLE IF NOT EXISTS sign_tickets (hash TEXT PRIMARY KEY, phone TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sync_items (
      account_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, device TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (account_id, kind, id));
    CREATE INDEX IF NOT EXISTS sync_rev ON sync_items(account_id, rev);
    CREATE INDEX IF NOT EXISTS sess_acct ON acct_sessions(account_id, ended_at);
  `);
  for (const [table, col, def] of [['activations', 'account_id', 'TEXT'], ['activations', 'parent', 'TEXT']]) {
    if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }

  /* ---------- 短信 ---------- */
  const smsConf = () => ({ id: getSetting('sms.akId'), secret: getSetting('sms.akSecret'), sign: getSetting('sms.sign'), template: getSetting('sms.template') || '100001', scheme: getSetting('sms.scheme') });
  const smsReady = () => { const c = smsConf(); return !!(c.id && c.secret && c.sign); };
  // 测试：SMS_DEV=1 时不真发，把验证码放在返回里（只给本地测试用，线上服务器不会设）
  const DEV = process.env.SMS_DEV === '1';
  const pct = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  async function aliyunRpc(action, params) {
    const c = smsConf();
    const all = { Format: 'JSON', Version: '2017-05-25', AccessKeyId: c.id, SignatureMethod: 'HMAC-SHA1', Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      SignatureVersion: '1.0', SignatureNonce: crypto.randomUUID(), Action: action, ...params };
    const canon = Object.keys(all).sort().map(k => `${pct(k)}=${pct(all[k])}`).join('&');
    const sig = crypto.createHmac('sha1', c.secret + '&').update(`POST&%2F&${pct(canon)}`).digest('base64');
    const body = `${canon}&Signature=${pct(sig)}`;
    const r = await fetch(process.env.SMS_ENDPOINT || 'https://dypnsapi.aliyuncs.com/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(10000) });
    return r.json();
  }
  async function sendSms(phone, code) {
    if (DEV && !smsReady()) return { ok: true, dev: true };
    if (!smsReady()) return { ok: false, error: 'sms-off' };
    const c = smsConf();
    try {
      const j = await aliyunRpc('SendSmsVerifyCode', { PhoneNumber: phone, SignName: c.sign, TemplateCode: c.template, TemplateParam: JSON.stringify({ code, min: '5' }), CodeLength: '6', ValidTime: '300', Interval: '60', ...(c.scheme ? { SchemeName: c.scheme } : {}) });
      if (j.Code === 'OK') return { ok: true };
      audit('sms.fail', { code: j.Code, msg: String(j.Message || '').slice(0, 120) });
      return { ok: false, error: /FREQUENCY|LIMIT/.test(j.Code || '') ? 'rate' : 'sms-fail' };
    } catch (e) { audit('sms.fail', { msg: e.message }); return { ok: false, error: 'sms-fail' }; }
  }

  /* ---------- 小工具 ---------- */
  const PHONE = /^1[3-9]\d{9}$/;
  const cleanPhone = v => String(v || '').replace(/\D/g, '').replace(/^86(?=1\d{10}$)/, '');
  const mask = p => p.slice(0, 3) + '****' + p.slice(7);
  const pwOk = pw => typeof pw === 'string' && pw.length >= 6 && pw.length <= 64;
  const sessionOf = token => {
    if (typeof token !== 'string' || token.length < 20) return null;
    return q('SELECT s.*, a.phone, a.pro_lid, a.rev arev FROM acct_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?').get(sha(token)) || null;
  };
  const devicesOf = accountId => q('SELECT id, device, platform, model, created_at, last_seen FROM acct_sessions WHERE account_id = ? AND ended_at IS NULL ORDER BY last_seen DESC').all(accountId);

  /* ---------- Pro 跟着账号 ---------- */
  const actValid = a => !!a && !a.revoked_at && !(a.exp && a.exp < now());
  /** The account's own Pro (an activation of a code or order), still valid? */
  function accountPro(acct) {
    if (!acct.pro_lid) return null;
    const a = q('SELECT * FROM activations WHERE id = ?').get(acct.pro_lid);
    return actValid(a) ? a : null;
  }
  /** This device's licence from the account's Pro: its own activation if it is the source, else a derived one. */
  function licenceFor(acct, device, platform, version, model, hw) {
    const src = accountPro(acct); if (!src) return null;
    if (src.device === device) return licence(src);
    let mine = q('SELECT * FROM activations WHERE parent = ? AND device = ? AND revoked_at IS NULL').get(src.id, device);
    if (!mine) {
      mine = { id: newId(), code: src.code, order_id: src.order_id, device, platform, app_version: version, created_at: now(), exp: src.exp || null };
      q('INSERT INTO activations(id, code, order_id, device, platform, app_version, created_at, last_seen, exp, model, hw, account_id, parent) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(mine.id, mine.code, mine.order_id, device, platform, version, mine.created_at, mine.created_at, mine.exp, model, hw || '', acct.id, src.id);
    }
    return licence(mine);
  }
  /** A device leaves the account (logout, kicked, account deleted): Pro it only had through the account goes. */
  const dropDerived = (accountId, device) => q('UPDATE activations SET revoked_at = ? WHERE account_id = ? AND parent IS NOT NULL AND device = ? AND revoked_at IS NULL').run(now(), accountId, device);
  /** Adopt the Pro this phone already has (sent as its licence id) if the account has none yet. */
  function adoptPro(acct, lid, device) {
    if (!lid || accountPro(acct)) return;
    const a = q('SELECT * FROM activations WHERE id = ?').get(cleanText(lid, 40));
    if (!actValid(a) || a.device !== device || a.parent) return;
    q('UPDATE accounts SET pro_lid = ? WHERE id = ?').run(a.id, acct.id);
    q('UPDATE activations SET account_id = ? WHERE id = ?').run(acct.id, a.id);
    acct.pro_lid = a.id;
    audit('account.pro', { acct: acct.id.slice(0, 8), lid: a.id.slice(0, 8) });
  }
  /** Revocation check for /api/check: a derived licence falls with its source. */
  function derivedRevoked(a) {
    if (!a?.parent) return false;
    const src = q('SELECT * FROM activations WHERE id = ?').get(a.parent);
    return !actValid(src);
  }

  /* ---------- 登录 / 设备 ---------- */
  function startSession(acct, b) {
    const device = cleanDevice(b.device), platform = cleanText(b.platform, 12), model = cleanText(b.model, 40), version = cleanText(b.version, 24);
    adoptPro(acct, b.lid, device);
    const token = crypto.randomBytes(32).toString('base64url'), t = now();
    let kicked = null;
    tx(() => {
      // the same device signing in again replaces its own earlier session
      for (const old of q('SELECT id FROM acct_sessions WHERE account_id = ? AND device = ? AND ended_at IS NULL').all(acct.id, device)) q("UPDATE acct_sessions SET ended_at = ?, ended_why = 'again' WHERE id = ?").run(t, old.id);
      const live = devicesOf(acct.id);
      // full: the device unused the longest makes room
      for (const s of live.slice(MAX_DEVICES - 1)) {
        q("UPDATE acct_sessions SET ended_at = ?, ended_why = 'kicked' WHERE id = ?").run(t, s.id);
        dropDerived(acct.id, s.device);
        kicked = s.model || s.platform || '另一台设备';
      }
      q('INSERT INTO acct_sessions(id, token_hash, account_id, device, platform, model, created_at, last_seen) VALUES(?, ?, ?, ?, ?, ?, ?, ?)').run(newId(), sha(token), acct.id, device, platform, model, t, t);
      q('UPDATE accounts SET last_login = ? WHERE id = ?').run(t, acct.id);
    });
    audit('account.login', { acct: acct.id.slice(0, 8), platform, model, ...(kicked ? { kicked } : {}) });
    const lic = licenceFor(acct, device, platform, version, model, cleanDevice(b.hw));
    return { token, phone: mask(acct.phone), rev: acct.rev, ...(lic ? { licence: lic } : {}), ...(kicked ? { kicked } : {}), maxDevices: MAX_DEVICES };
  }
  function takeCode(phone, purpose, code) {
    const row = q('SELECT * FROM sms_codes WHERE phone = ? AND purpose = ?').get(phone, purpose);
    if (!row || now() - row.created_at > CODE_TTL) return 'code-expired';
    if (row.tries >= CODE_TRIES) return 'code-expired';
    if (sha(phone + ':' + String(code || '').trim()) !== row.code_hash) { q('UPDATE sms_codes SET tries = tries + 1 WHERE phone = ? AND purpose = ?').run(phone, purpose); return 'code-wrong'; }
    q('DELETE FROM sms_codes WHERE phone = ? AND purpose = ?').run(phone, purpose);
    return '';
  }

  /* ---------- 同步 ---------- */
  const PAGE = 2000;
  function sync(s, b) {
    const since = Math.max(0, Math.floor(Number(b.since) || 0));
    const changes = Array.isArray(b.changes) ? b.changes.slice(0, 3000) : [];
    let rev = s.arev;
    if (changes.length) tx(() => {
      rev = q('SELECT rev FROM accounts WHERE id = ?').get(s.account_id).rev;
      const up = q(`INSERT INTO sync_items(account_id, kind, id, rev, deleted, data, updated_at, device) VALUES(?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id, kind, id) DO UPDATE SET rev = excluded.rev, deleted = excluded.deleted, data = excluded.data, updated_at = excluded.updated_at, device = excluded.device`);
      const t = now();
      for (const c of changes) {
        if (!c || !KINDS.has(c.kind) || typeof c.id !== 'string' || !c.id || c.id.length > 120) continue;
        const data = c.deleted ? '' : JSON.stringify(c.data ?? null);
        if (data.length > 20000) continue;
        up.run(s.account_id, c.kind, c.id, ++rev, c.deleted ? 1 : 0, data, t, s.device);
      }
      q('UPDATE accounts SET rev = ? WHERE id = ?').run(rev, s.account_id);
    });
    const rows = q('SELECT kind, id, rev, deleted, data FROM sync_items WHERE account_id = ? AND rev > ? ORDER BY rev LIMIT ?').all(s.account_id, since, PAGE + 1);
    const more = rows.length > PAGE; if (more) rows.length = PAGE;
    return { rev: more ? rows[rows.length - 1].rev : rev, more, changes: rows.map(r => ({ kind: r.kind, id: r.id, deleted: !!r.deleted, ...(r.deleted ? {} : { data: JSON.parse(r.data) }) })) };
  }

  /* ---------- 路由 ---------- */
  const TEXT = { phone: '手机号格式不对', 'code-wrong': '验证码不对', 'code-expired': '验证码已过期，请重新获取', 'sms-off': '短信验证码还没开通，请先用密码登录', 'sms-fail': '短信发送失败，稍后再试',
    password: '密码至少 6 位', 'pw-wrong': '密码不对', 'no-account': '这个手机号还没注册，请用验证码登录', exists: '这个手机号已经注册过了，请直接登录', ticket: '验证已过期，请重新获取验证码',
    signed_out: '已退出登录', kicked: '这个账号已在别的设备登录，这台设备已退出' };
  /** Returns true when the request was an account / sync request (and has been answered). */
  async function handle(p, req, b, ip, out, err) {
    if (!p.startsWith('/api/account/') && p !== '/api/sync') return false;
    const fail = (e, extra) => { out(e === 'rate' ? 429 : e === 'signed_out' || e === 'kicked' ? 401 : 400, { error: e, message: TEXT[e] || ctx.ERR_TEXT[e] || e, ...extra }); return true; };
    const auth = () => {
      const s = sessionOf(b.token);
      if (!s) return { e: 'signed_out' };
      if (s.ended_at) return { e: s.ended_why === 'kicked' ? 'kicked' : 'signed_out' };
      if (now() - s.last_seen > 60e3) q('UPDATE acct_sessions SET last_seen = ? WHERE id = ?').run(now(), s.id);
      return { s };
    };
    const a = p.slice('/api/account/'.length);

    if (a === 'sms') {
      const phone = cleanPhone(b.phone), purpose = b.purpose === 'reset' ? 'reset' : 'login', forNew = b.purpose === 'register';
      if (!PHONE.test(phone)) return fail('phone');
      const last = q('SELECT created_at FROM sms_codes WHERE phone = ? AND purpose = ?').get(phone, purpose);
      if (last && now() - last.created_at < 60e3) return fail('rate', { wait: Math.ceil((60e3 - (now() - last.created_at)) / 1000) });
      if (limited('sms-day:' + phone, 10, 864e5) || limited('sms-ip:' + ip, 30, 36e5)) return fail('rate');
      if (purpose === 'reset' && !q('SELECT 1 FROM accounts WHERE phone = ?').get(phone)) return fail('no-account');
      if (forNew && q('SELECT 1 FROM accounts WHERE phone = ?').get(phone)) return fail('exists');
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      const r = await sendSms(phone, code);
      if (!r.ok) return fail(r.error);
      q('INSERT INTO sms_codes(phone, purpose, code_hash, created_at, tries) VALUES(?, ?, ?, ?, 0) ON CONFLICT(phone, purpose) DO UPDATE SET code_hash = excluded.code_hash, created_at = excluded.created_at, tries = 0')
        .run(phone, purpose, sha(phone + ':' + code), now());
      audit('sms.send', { phone: mask(phone), purpose });
      out(200, { ok: true, wait: 60, ...(r.dev ? { devCode: code } : {}) }); return true;
    }
    if (a === 'code-login') {
      const phone = cleanPhone(b.phone); if (!PHONE.test(phone)) return fail('phone');
      if (over('code-fail:' + ip, 30, 36e5)) return fail('rate');
      const e = takeCode(phone, 'login', b.code); if (e) { limited('code-fail:' + ip, 1e9, 36e5); return fail(e); }
      const acct = q('SELECT * FROM accounts WHERE phone = ?').get(phone);
      if (acct) { out(200, startSession(acct, b)); return true; }
      // a new number: the code proved it is theirs; they set a password next
      const ticket = crypto.randomBytes(24).toString('base64url');
      q('DELETE FROM sign_tickets WHERE expires_at < ?').run(now());
      q('INSERT INTO sign_tickets(hash, phone, expires_at) VALUES(?, ?, ?)').run(sha(ticket), phone, now() + TICKET_TTL);
      out(200, { status: 'new', ticket, phone: mask(phone) }); return true;
    }
    if (a === 'register') {
      if (!pwOk(b.password)) return fail('password');
      let phone;
      if (b.ticket) { // after a code login with a new number
        const tk = q('SELECT * FROM sign_tickets WHERE hash = ?').get(sha(String(b.ticket)));
        if (!tk || tk.expires_at < now()) return fail('ticket');
        q('DELETE FROM sign_tickets WHERE hash = ?').run(tk.hash);
        phone = tk.phone;
      } else { // 注册 page: number + code + password in one go
        phone = cleanPhone(b.phone); if (!PHONE.test(phone)) return fail('phone');
        if (q('SELECT 1 FROM accounts WHERE phone = ?').get(phone)) return fail('exists');
        if (over('code-fail:' + ip, 30, 36e5)) return fail('rate');
        const e = takeCode(phone, 'login', b.code); if (e) { limited('code-fail:' + ip, 1e9, 36e5); return fail(e); }
      }
      if (q('SELECT 1 FROM accounts WHERE phone = ?').get(phone)) return fail('exists');
      const acct = { id: newId(), phone, pw: hashPw(b.password), created_at: now(), rev: 0, pro_lid: null };
      q('INSERT INTO accounts(id, phone, pw, created_at) VALUES(?, ?, ?, ?)').run(acct.id, acct.phone, acct.pw, acct.created_at);
      audit('account.new', { acct: acct.id.slice(0, 8), phone: mask(acct.phone) });
      out(200, { ...startSession(acct, b), created: true }); return true;
    }
    if (a === 'password-login') {
      const phone = cleanPhone(b.phone); if (!PHONE.test(phone)) return fail('phone');
      if (over('pw-fail:' + phone, 8, 15 * 60e3) || over('pw-fail-ip:' + ip, 40, 15 * 60e3)) return fail('rate');
      const acct = q('SELECT * FROM accounts WHERE phone = ?').get(phone);
      if (!acct) return fail('no-account', { message: '这个手机号还没注册，请先注册' });
      if (!checkPw(String(b.password || ''), acct.pw)) { limited('pw-fail:' + phone, 1e9, 15 * 60e3); limited('pw-fail-ip:' + ip, 1e9, 15 * 60e3); return fail('pw-wrong'); }
      out(200, startSession(acct, b)); return true;
    }
    if (a === 'reset') { // 忘记密码：验证码 + 新密码，然后直接登录
      const phone = cleanPhone(b.phone); if (!PHONE.test(phone)) return fail('phone');
      if (!pwOk(b.password)) return fail('password');
      if (over('code-fail:' + ip, 30, 36e5)) return fail('rate');
      const e = takeCode(phone, 'reset', b.code); if (e) { limited('code-fail:' + ip, 1e9, 36e5); return fail(e); }
      const acct = q('SELECT * FROM accounts WHERE phone = ?').get(phone); if (!acct) return fail('no-account');
      q('UPDATE accounts SET pw = ? WHERE id = ?').run(hashPw(b.password), acct.id);
      audit('account.reset', { acct: acct.id.slice(0, 8) });
      out(200, startSession(acct, b)); return true;
    }

    const { s, e } = auth(); if (e) return fail(e);
    if (p === '/api/sync') {
      if (limited('sync:' + s.id, 600, 36e5)) return fail('rate');
      out(200, sync(s, b)); return true;
    }
    if (a === 'me') {
      const acct = q('SELECT * FROM accounts WHERE id = ?').get(s.account_id);
      const lic = b.wantLicence ? licenceFor(acct, s.device, s.platform, cleanText(b.version, 24), s.model, cleanDevice(b.hw)) : null;
      out(200, { phone: mask(s.phone), rev: acct.rev, maxDevices: MAX_DEVICES, pro: !!accountPro(acct), ...(lic ? { licence: lic } : {}),
        devices: devicesOf(s.account_id).map(d => ({ id: d.id, model: d.model, platform: d.platform, lastSeen: d.last_seen, me: d.id === s.id })) });
      return true;
    }
    if (a === 'password') {
      if (!pwOk(b.password)) return fail('password');
      const acct = q('SELECT * FROM accounts WHERE id = ?').get(s.account_id);
      if (over('pw-fail:' + acct.phone, 8, 15 * 60e3)) return fail('rate');
      if (!checkPw(String(b.old || ''), acct.pw)) { limited('pw-fail:' + acct.phone, 1e9, 15 * 60e3); return fail('pw-wrong', { message: '原密码不对' }); }
      q('UPDATE accounts SET pw = ? WHERE id = ?').run(hashPw(b.password), acct.id);
      audit('account.password', { acct: acct.id.slice(0, 8) });
      out(200, { ok: true }); return true;
    }
    if (a === 'remove-device') {
      const d = q('SELECT * FROM acct_sessions WHERE id = ? AND account_id = ? AND ended_at IS NULL').get(cleanText(b.id, 40), s.account_id);
      if (d) { q("UPDATE acct_sessions SET ended_at = ?, ended_why = 'kicked' WHERE id = ?").run(now(), d.id); dropDerived(s.account_id, d.device); }
      out(200, { ok: true }); return true;
    }
    if (a === 'logout') {
      q("UPDATE acct_sessions SET ended_at = ?, ended_why = 'logout' WHERE id = ?").run(now(), s.id);
      dropDerived(s.account_id, s.device);
      out(200, { ok: true }); return true;
    }
    if (a === 'delete') { // 注销账号：要密码；服务器上的待办和登录记录全部删除，各设备本机的数据不动
      const acct = q('SELECT * FROM accounts WHERE id = ?').get(s.account_id);
      if (over('pw-fail:' + acct.phone, 8, 15 * 60e3)) return fail('rate');
      if (!checkPw(String(b.password || ''), acct.pw)) { limited('pw-fail:' + acct.phone, 1e9, 15 * 60e3); return fail('pw-wrong', { message: '密码不对' }); }
      tx(() => {
        q('UPDATE activations SET revoked_at = ? WHERE account_id = ? AND parent IS NOT NULL AND revoked_at IS NULL').run(now(), acct.id);
        q('UPDATE activations SET account_id = NULL WHERE account_id = ?').run(acct.id);
        q('DELETE FROM sync_items WHERE account_id = ?').run(acct.id);
        q('DELETE FROM acct_sessions WHERE account_id = ?').run(acct.id);
        q('DELETE FROM sms_codes WHERE phone = ?').run(acct.phone);
        q('DELETE FROM accounts WHERE id = ?').run(acct.id);
      });
      audit('account.delete', { acct: acct.id.slice(0, 8) });
      out(200, { ok: true }); return true;
    }
    out(404, { error: 'not-found' }); return true;
  }

  const stats = () => ({
    accounts: q('SELECT COUNT(*) n FROM accounts').get().n,
    online: q('SELECT COUNT(DISTINCT account_id) n FROM acct_sessions WHERE ended_at IS NULL AND last_seen > ?').get(now() - 7 * 864e5).n,
    smsReady: smsReady(),
  });
  return { handle, derivedRevoked, stats, smsReady };
}
