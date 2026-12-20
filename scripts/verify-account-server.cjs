// 1.48 账号后台：手机号验证码注册（设密码）、密码登录、忘记密码、两台设备上限（第三台挤掉最久没用的）、
// 按条同步（推改动、拉别人的改动、删除标记、分页）、Pro 跟着账号（同源凭证、退出收回、原凭证撤销后一起失效）、
// 注销账号、短信与密码的限频、阿里云短信签名请求的格式。
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const PORT = 8890 + Math.floor(Math.random() * 100), BASE = `http://127.0.0.1:${PORT}`;
const SMS_PORT = PORT + 200;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-acct-'));

(async () => {
  // a stand-in for Aliyun's SMS endpoint: records the signed request
  const smsSeen = [];
  const sms = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { smsSeen.push(b); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ Code: 'OK', Success: true })); }); }).listen(SMS_PORT);
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1', SMS_DEV: '1', SMS_ENDPOINT: `http://127.0.0.1:${SMS_PORT}/` } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const setupToken = /设置口令是\s+(\S+)/.exec(log)?.[1];
  let cookie = '';
  const call = async (p, body, { admin = false, method = 'POST', ip } = {}) => {
    const headers = { 'content-type': 'application/json' }; if (admin) { headers['x-suisui-admin'] = '1'; if (cookie) headers.cookie = cookie; }
    const r = await fetch(BASE + p, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
    const set = r.headers.get('set-cookie'); if (set && admin) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
  const dev = (n, extra = {}) => ({ device: 'dev-' + n, platform: 'android', model: '手机' + n, version: '1.48', ...extra });
  try {
    // ---- 注册：验证码 → 设密码
    assert.equal((await call('/api/account/sms', { phone: '123' })).body.error, 'phone', 'bad number');
    let r = await call('/api/account/sms', { phone: '13800138000' });
    assert.equal(r.status, 200); const code1 = r.body.devCode; assert.match(code1, /^\d{6}$/);
    assert.equal((await call('/api/account/sms', { phone: '13800138000' })).body.error, 'rate', 'one code a minute');
    assert.equal((await call('/api/account/code-login', { phone: '13800138000', code: '000000', ...dev(1) })).body.error, code1 === '000000' ? undefined : 'code-wrong');
    r = await call('/api/account/code-login', { phone: '13800138000', code: code1, ...dev(1) });
    assert.equal(r.body.status, 'new', 'new number asks for a password'); assert.equal(r.body.phone, '138****8000');
    assert.equal((await call('/api/account/code-login', { phone: '13800138000', code: code1, ...dev(1) })).body.error, 'code-expired', 'a code works once');
    assert.equal((await call('/api/account/register', { ticket: r.body.ticket, password: '12345', ...dev(1) })).body.error, 'password', '6 chars at least');
    r = await call('/api/account/register', { ticket: r.body.ticket, password: '123456', ...dev(1) });
    assert.equal(r.status, 200); assert.ok(r.body.token && r.body.created); const tok1 = r.body.token;
    assert.equal((await call('/api/account/register', { ticket: 'x', password: '123456', ...dev(1) })).body.error, 'ticket');

    // ---- 密码登录 / 错误 / 限频
    assert.equal((await call('/api/account/password-login', { phone: '13800138000', password: 'wrong!', ...dev(2) })).body.error, 'pw-wrong');
    assert.equal((await call('/api/account/password-login', { phone: '13900000000', password: '123456', ...dev(2) })).body.error, 'no-account', 'unknown number: told to register');
    // one-step 注册: number + code + password
    assert.equal((await call('/api/account/sms', { phone: '13800138000', purpose: 'register' })).body.error, 'exists', 'registered number: told to sign in');
    r = await call('/api/account/sms', { phone: '13900000001', purpose: 'register' });
    assert.equal((await call('/api/account/register', { phone: '13900000001', code: '1', password: '123456', ...dev(7) })).body.error, 'code-wrong');
    let reg = await call('/api/account/register', { phone: '13900000001', code: r.body.devCode, password: '123456', ...dev(7) });
    assert.equal(reg.status, 200); assert.ok(reg.body.created && reg.body.token);
    assert.equal((await call('/api/account/register', { phone: '13900000001', code: '123456', password: '123456', ...dev(7) })).body.error, 'exists');
    await call('/api/account/logout', { token: reg.body.token });
    r = await call('/api/account/password-login', { phone: '+86 138 0013 8000', password: '123456', ...dev(2) });
    assert.equal(r.status, 200); const tok2 = r.body.token; assert.ok(!r.body.kicked, 'two devices fit');

    // ---- 同步：设备 1 推，设备 2 拉；删除；后写为准
    r = await call('/api/sync', { token: tok1, since: 0, changes: [{ kind: 'task', id: 't1', data: { id: 't1', title: '买菜' } }, { kind: 'group', id: 'work', data: { id: 'work', name: '工作' } }, { kind: 'bogus', id: 'x', data: 1 }] });
    assert.equal(r.body.rev, 2, 'two valid changes'); const rev1 = r.body.rev;
    r = await call('/api/sync', { token: tok2, since: 0, changes: [] });
    assert.deepEqual(r.body.changes.map(c => c.id).sort(), ['t1', 'work']); assert.equal(r.body.changes.find(c => c.id === 't1').data.title, '买菜');
    r = await call('/api/sync', { token: tok2, since: r.body.rev, changes: [{ kind: 'task', id: 't1', data: { id: 't1', title: '买菜和水果' } }, { kind: 'task', id: 't2', data: { id: 't2', title: '跑步' } }] });
    r = await call('/api/sync', { token: tok1, since: rev1, changes: [{ kind: 'task', id: 't2', deleted: true }] });
    const got = Object.fromEntries(r.body.changes.map(c => [c.id, c]));
    assert.equal(got.t1.data.title, '买菜和水果', 'the other device\'s edit arrives'); assert.equal(got.t2.deleted, true, 'the later delete wins');
    r = await call('/api/sync', { token: tok2, since: 0 });
    assert.equal(r.body.changes.find(c => c.id === 't2').deleted, true, 'tombstone reaches the other device');
    // paging
    const many = Array.from({ length: 2500 }, (_, i) => ({ kind: 'log', id: 'l' + i, data: { i } }));
    await call('/api/sync', { token: tok1, since: 0, changes: many });
    r = await call('/api/sync', { token: tok2, since: 0 }); assert.equal(r.body.more, true); assert.equal(r.body.changes.length, 2000);
    r = await call('/api/sync', { token: tok2, since: r.body.rev }); assert.equal(r.body.more, false); assert.ok(r.body.changes.length >= 500);
    assert.equal((await call('/api/sync', { token: 'nope-nope-nope-nope-nope', since: 0 })).status, 401, 'no token, no data');

    // ---- 第三台：挤掉最久没用的（设备 1 最后一次用是注册时；设备 2 刚刚同步过 → 但设备 1 也同步过，挤掉 last_seen 更早的）
    await new Promise(res => setTimeout(res, 20));
    r = await call('/api/account/password-login', { phone: '13800138000', password: '123456', ...dev(3) });
    assert.equal(r.status, 200); assert.ok(r.body.kicked, 'third device pushes one out'); const tok3 = r.body.token;
    const s1 = await call('/api/sync', { token: tok1, since: 0 }), s2 = await call('/api/sync', { token: tok2, since: 0 });
    assert.deepEqual([s1.status, s2.status].sort(), [200, 401], 'exactly one of the first two is out');
    const out = s1.status === 401 ? s1 : s2; assert.equal(out.body.error, 'kicked'); assert.match(out.body.message, /别的设备登录/);
    const live = s1.status === 401 ? tok2 : tok1;
    r = await call('/api/account/me', { token: tok3 }); assert.equal(r.body.devices.length, 2); assert.equal(r.body.devices.filter(d => d.me).length, 1);
    // the same device signing in again does not take a second seat
    r = await call('/api/account/password-login', { phone: '13800138000', password: '123456', ...dev(3) }); assert.ok(!r.body.kicked, 'same device again: no one kicked');
    const tok3b = r.body.token; assert.equal((await call('/api/sync', { token: tok3, since: 0 })).status, 401, 'its old token ends');
    assert.equal((await call('/api/sync', { token: live, since: 0 })).status, 200, 'the other device stays');

    // ---- 忘记密码
    r = await call('/api/account/sms', { phone: '13700000000', purpose: 'reset' }); assert.equal(r.body.error, 'no-account');
    r = await call('/api/account/sms', { phone: '13800138000', purpose: 'reset' });
    r = await call('/api/account/reset', { phone: '13800138000', code: r.body.devCode, password: 'newpass1', ...dev(3) });
    assert.equal(r.status, 200); const tok3c = r.body.token;
    assert.equal((await call('/api/account/password-login', { phone: '13800138000', password: '123456', ...dev(3) })).body.error, 'pw-wrong', 'old password gone');
    assert.equal((await call('/api/account/password', { token: tok3c, old: 'nope', password: 'abcdef' })).body.error, 'pw-wrong');
    assert.equal((await call('/api/account/password', { token: tok3c, old: 'newpass1', password: 'abcdef' })).status, 200);
    r = await call('/api/account/password-login', { phone: '13800138000', password: 'abcdef', ...dev(3) }); assert.equal(r.status, 200); let tokA = r.body.token;

    // ---- Pro 跟着账号
    assert.equal((await call('/admin/api/setup', { token: setupToken, password: 'correct horse battery' }, { admin: true })).status, 200);
    r = await call('/admin/api/codes', { count: 1, maxDevices: 1 }, { admin: true }); const code = r.body.codes[0];
    r = await call('/api/redeem', { code, device: 'dev-9', platform: 'android' }); assert.ok(r.body.licence, 'phone 9 buys Pro');
    const lid9 = JSON.parse(Buffer.from(r.body.licence.split('.')[0], 'base64url')).lid;
    r = await call('/api/account/sms', { phone: '13600000000' }); r = await call('/api/account/code-login', { phone: '13600000000', code: r.body.devCode, ...dev(9) });
    r = await call('/api/account/register', { ticket: r.body.ticket, password: 'secret9', ...dev(9), lid: lid9 });
    assert.ok(r.body.licence, 'its own Pro comes back'); assert.equal(JSON.parse(Buffer.from(r.body.licence.split('.')[0], 'base64url')).lid, lid9);
    r = await call('/api/account/password-login', { phone: '13600000000', password: 'secret9', ...dev(8) });
    assert.ok(r.body.licence, 'the account\'s other device gets Pro'); const tok8 = r.body.token;
    const lic8 = JSON.parse(Buffer.from(r.body.licence.split('.')[0], 'base64url')); assert.equal(lic8.dev, 'dev-8'); assert.notEqual(lic8.lid, lid9);
    assert.equal((await call('/api/check', { lid: lic8.lid, device: 'dev-8' })).body.ok, true);
    assert.equal((await call('/api/redeem', { code, device: 'dev-7', platform: 'android' })).body.error, 'full', 'the derived licence does not use a seat of the code… and the code is still full with its one device');
    await call('/api/account/logout', { token: tok8 });
    assert.equal((await call('/api/check', { lid: lic8.lid, device: 'dev-8' })).body.ok, false, 'logging out takes the account\'s Pro back');
    r = await call('/api/account/password-login', { phone: '13600000000', password: 'secret9', ...dev(8) }); const lic8b = JSON.parse(Buffer.from(r.body.licence.split('.')[0], 'base64url'));
    await call(`/admin/api/activations/${lid9}/revoke`, {}, { admin: true });
    assert.equal((await call('/api/check', { lid: lic8b.lid, device: 'dev-8' })).body.ok, false, 'revoking the source revokes the derived one');
    r = await call('/api/account/me', { token: r.body.token }); assert.equal(r.body.pro, false);

    // ---- 注销
    assert.equal((await call('/api/account/delete', { token: tokA, password: 'wrong' })).body.error, 'pw-wrong');
    assert.equal((await call('/api/account/delete', { token: tokA, password: 'abcdef' })).status, 200);
    assert.equal((await call('/api/sync', { token: live, since: 0 })).status, 401, 'every device is signed out');
    assert.equal((await call('/api/account/password-login', { phone: '13800138000', password: 'abcdef', ...dev(1) })).body.error, 'no-account', 'account gone');

    // ---- 管理后台：短信设置，密钥不回显；配好后真按阿里云格式签名发送
    assert.equal((await call('/admin/api/sms', {}, { method: 'GET' })).status, 401, 'admin only');
    r = await call('/admin/api/sms', { akId: 'LTAItest', akSecret: 'shh-secret', sign: '速通互联验证码', template: '100001' }, { admin: true, method: 'PUT' });
    assert.equal(r.body.smsReady, true);
    r = await call('/admin/api/sms', null, { admin: true, method: 'GET' }); assert.equal(r.body.hasSecret, true); assert.ok(!JSON.stringify(r.body).includes('shh-secret'), 'secret never shown');
    r = await call('/api/account/sms', { phone: '13500000000' }); assert.equal(r.status, 200); assert.ok(!r.body.devCode, 'real sending: no code in the answer');
    const sent = new URLSearchParams(smsSeen.pop());
    assert.equal(sent.get('Action'), 'SendSmsVerifyCode'); assert.equal(sent.get('PhoneNumber'), '13500000000'); assert.equal(sent.get('SignName'), '速通互联验证码');
    assert.match(JSON.parse(sent.get('TemplateParam')).code, /^\d{6}$/); assert.ok(sent.get('Signature')); assert.equal(sent.get('AccessKeyId'), 'LTAItest');
    // the signature: HMAC-SHA1 over the sorted, percent-encoded parameters (Aliyun RPC v1)
    const crypto = require('crypto'); const pct = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const params = [...sent.entries()].filter(([k]) => k !== 'Signature').sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => `${pct(k)}=${pct(v)}`).join('&');
    assert.equal(sent.get('Signature'), crypto.createHmac('sha1', 'shh-secret&').update('POST&%2F&' + pct(params)).digest('base64'));
    r = await call('/admin/api/accounts', null, { admin: true, method: 'GET' }); assert.equal(r.body.accounts, 2); assert.match(r.body.list[0].phone, /\*{4}/);
    console.log('account server ok');
  } catch (e) { console.error(e); console.error(log.slice(-2000)); process.exitCode = 1; }
  finally { proc.kill(); sms.close(); fs.rmSync(data, { recursive: true, force: true }); }
})();
