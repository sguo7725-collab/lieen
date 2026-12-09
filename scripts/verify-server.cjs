// 碎碎清单 Pro 后台: starts server/index.mjs on a throwaway data folder and walks every flow —
// setup and sign-in, codes (create, redeem, device limit, restore on the same device, disable, reset), 扫码付款 orders
// (create → confirm → the app's poll gets a licence), refunds revoke, licences verify with WebCrypto exactly like the app,
// admin endpoints refuse requests without a session or the CSRF header, rate limits, stats.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const PORT = 8790 + Math.floor(Math.random() * 100), BASE = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-server-'));

(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const token = /设置口令是\s+(\S+)/.exec(log)?.[1]; assert.ok(token, 'server prints a one-time setup token:\n' + log);
  let cookie = '';
  const call = async (p, { method = 'GET', body, admin = true, raw, type } = {}) => {
    const headers = {}; if (admin) { headers['x-suisui-admin'] = '1'; if (cookie) headers.cookie = cookie; }
    if (body !== undefined) headers['content-type'] = type || 'application/json';
    const r = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set && admin) cookie = set.split(';')[0];
    const ct = r.headers.get('content-type') || ''; return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
  };
  try {
    // ---- setup and auth
    assert.equal((await call('/admin/api/state')).body.setup, true);
    assert.equal((await call('/admin/api/setup', { method: 'POST', body: { token: 'nope', password: 'abcdefghijk' } })).status, 403, 'wrong setup token is refused');
    assert.equal((await call('/admin/api/setup', { method: 'POST', body: { token, password: 'short' } })).status, 400, 'short password is refused');
    assert.equal((await call('/admin/api/setup', { method: 'POST', body: { token, password: 'correct horse battery' } })).status, 200);
    assert.equal((await call('/admin/api/setup', { method: 'POST', body: { token, password: 'another password' } })).status, 400, 'setup works once');
    const saved = cookie; cookie = '';
    assert.equal((await call('/admin/api/stats')).status, 401, 'admin API needs a session');
    assert.equal((await call('/admin/api/login', { method: 'POST', body: { password: 'wrong wrong' } })).status, 401);
    assert.equal((await call('/admin/api/login', { method: 'POST', body: { password: 'correct horse battery' } })).status, 200);
    assert.ok(cookie && cookie !== saved, 'login sets a session cookie');
    assert.equal((await fetch(BASE + '/admin/api/codes', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{"count":1}' })).status, 403, 'writes need the CSRF header');
    const page = await fetch(BASE + '/admin/'); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);

    // ---- licence key published for the app
    const cfg = (await call('/admin/api/app-config')).body; assert.equal(cfg.publicKey.crv, 'P-256');
    const key = await crypto.subtle.importKey('jwk', { ...cfg.publicKey, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const verify = async lic => { const [b, s] = lic.split('.'); const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(s, 'base64url'), new TextEncoder().encode(b)); return ok && JSON.parse(Buffer.from(b, 'base64url').toString()); };

    // ---- codes
    const made = (await call('/admin/api/codes', { method: 'POST', body: { count: 3, maxDevices: 2, batch: '测试批次', note: 'x' } })).body;
    assert.equal(made.codes.length, 3); assert.match(made.codes[0], /^SUISUI-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    const code = made.codes[0], pub = (p, body) => call(p, { method: 'POST', body, admin: false });
    let r = await pub('/api/redeem', { code: code.toLowerCase().replace(/-/g, ' '), device: 'dev-a', platform: 'android', version: '1.20' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); const lic = await verify(r.body.licence); assert.ok(lic, 'licence signature verifies with WebCrypto'); assert.equal(lic.dev, 'dev-a');
    const again = await pub('/api/redeem', { code, device: 'dev-a', platform: 'android' }); assert.equal(again.status, 200, 'same device redeems again (restore)'); assert.equal((await verify(again.body.licence)).lid, lic.lid, 'restore returns the same unlock');
    assert.equal((await pub('/api/redeem', { code, device: 'dev-b', platform: 'web' })).status, 200);
    r = await pub('/api/redeem', { code, device: 'dev-c', platform: 'web' }); assert.equal(r.body.error, 'full', 'device limit holds'); assert.match(r.body.message, /已满/);
    assert.equal((await pub('/api/redeem', { code: 'SUISUI-2222-2222-2222', device: 'dev-a' })).body.error, 'bad');
    assert.equal((await call(`/admin/api/codes/${code}/reset`, { method: 'POST' })).status, 200);
    assert.equal((await pub('/api/redeem', { code, device: 'dev-c', platform: 'web' })).status, 200, 'reset frees the devices');
    assert.equal((await pub('/api/check', { lid: lic.lid, device: 'dev-a' })).body.ok, false, 'reset withdrew dev-a');
    await call(`/admin/api/codes/${made.codes[1]}/disable`, { method: 'POST' });
    assert.equal((await pub('/api/redeem', { code: made.codes[1], device: 'dev-a' })).body.error, 'disabled');
    const list = (await call('/admin/api/codes?batch=' + encodeURIComponent('测试批次'))).body; assert.equal(list.list.length, 3);
    const csv = await call('/admin/api/codes.csv'); assert.match(csv.body, /兑换码,批次/); assert.match(csv.body, new RegExp(code));
    // 1.23 phone model: kept with the unlock and the order (after-sales help), shown in the admin
    const mc = (await call('/admin/api/codes', { method: 'POST', body: { count: 1, batch: '型号' } })).body.codes[0];
    assert.equal((await pub('/api/redeem', { code: mc, device: 'dev-model-1', platform: 'android', model: 'Xiaomi 14' })).status, 200);
    const acts = (await call('/admin/api/activations')).body; const row = (acts.list || acts).find(a => a.device === 'dev-model-1');
    assert.equal(row.model, 'Xiaomi 14', 'the phone model is saved with the unlock');
    await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'reset', codes: [mc] } }); await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'delete', codes: [mc] } }); // (and gone again, so the counts below stay as they were)
    // 分组: 12 codes, 5 per group → 3 groups; export one group, several groups, or ticked codes; bulk disable/enable
    const g = (await call('/admin/api/codes', { method: 'POST', body: { count: 12, groupSize: 5, batch: '活动' } })).body;
    assert.deepEqual(g.groups.map(x => [x.batch, x.codes.length]), [['活动 第 1 组', 5], ['活动 第 2 组', 5], ['活动 第 3 组', 2]], 'split into groups of 5');
    const bs = (await call('/admin/api/codes')).body.batches.filter(b => b.batch.startsWith('活动')).map(b => b.batch);
    assert.deepEqual(bs, ['活动 第 1 组', '活动 第 2 组', '活动 第 3 组'], 'groups listed in order');
    const one = (await call('/admin/api/codes.csv?batch=' + encodeURIComponent('活动 第 2 组'))).body.trim().split('\n');
    assert.equal(one.length, 6, 'one group exports its 5 codes'); assert.ok(g.groups[1].codes.every(c => one.some(l => l.includes(c))));
    const two = (await call('/admin/api/codes.csv?batch=' + encodeURIComponent('活动 第 1 组') + '&batch=' + encodeURIComponent('活动 第 3 组'))).body.trim().split('\n');
    assert.equal(two.length, 8, 'two groups export together');
    const sel = (await call('/admin/api/codes.csv?codes=' + g.codes.slice(0, 3).join(','))).body.trim().split('\n');
    assert.equal(sel.length, 4, 'ticked codes export');
    assert.equal((await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'disable', codes: g.groups[2].codes } })).body.count, 2);
    assert.equal((await pub('/api/redeem', { code: g.groups[2].codes[0], device: 'dev-g' })).body.error, 'disabled', 'bulk disable');
    await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'enable', codes: g.groups[2].codes } });
    assert.equal((await pub('/api/redeem', { code: g.groups[2].codes[0], device: 'dev-g' })).status, 200, 'bulk enable');
    assert.equal((await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'reset', codes: [g.groups[2].codes[0]] } })).body.count, 1, 'bulk reset frees the device');
    assert.equal((await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'drop', codes: [] } })).status, 400);

    // ---- 扫码付款 order
    await call('/admin/api/settings', { method: 'PUT', body: { payMode: 'qr', price: 2800, contact: '小红书 @碎碎清单' } });
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
    assert.equal((await call('/admin/api/qr', { method: 'POST', body: png, raw: true, type: 'image/png' })).status, 200);
    const pubCfg = (await call('/api/config', { admin: false })).body; assert.equal(pubCfg.pay.mode, 'qr'); assert.equal(pubCfg.pay.hasQr, true); assert.equal(pubCfg.price, 2800);
    assert.equal((await fetch(BASE + '/api/qr')).headers.get('access-control-allow-origin'), '*');
    const o = (await pub('/api/orders', { device: 'phone-1', platform: 'android', note: '微信' })).body; assert.match(o.id, /^S[2-9A-Z]{6}$/); assert.equal(o.status, 'pending');
    assert.equal((await pub('/api/orders', { device: 'phone-1', platform: 'android' })).body.id, o.id, 'one open order per device');
    assert.equal((await pub(`/api/orders/${o.id}/status`, { device: 'phone-1' })).body.status, 'pending');
    assert.equal((await pub(`/api/orders/${o.id}/status`, { device: 'someone-else' })).body.error, 'not-found', 'only the ordering device can poll it');
    assert.equal((await call(`/admin/api/orders/${o.id}/confirm`, { method: 'POST' })).status, 200);
    const paid = (await pub(`/api/orders/${o.id}/status`, { device: 'phone-1', platform: 'android' })).body;
    assert.equal(paid.status, 'paid'); assert.match(paid.code, /^SUISUI-/); const ol = await verify(paid.licence); assert.equal(ol.src, 'order'); assert.equal(ol.ref, o.id);
    // 删除: codes gone for good, their devices revoked; a paid order's own code is kept
    const del = await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'delete', codes: [...g.groups[0].codes, paid.code] } });
    assert.equal(del.body.count, 5, 'five group codes deleted'); assert.equal(del.body.kept, 1, "the paid order's code is kept");
    const busy = (await call('/admin/api/codes', { method: 'POST', body: { count: 1, batch: '在用' } })).body.codes[0];
    await pub('/api/redeem', { code: busy, device: 'dev-busy', platform: 'android' });
    const d2 = (await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'delete', codes: [busy] } })).body;
    assert.equal(d2.count, 0); assert.equal(d2.inUse, 1, 'a code a device is using is not deleted');
    await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'reset', codes: [busy] } });
    assert.equal((await call('/admin/api/codes/bulk', { method: 'POST', body: { act: 'delete', codes: [busy] } })).body.count, 1, 'after 清空设备 it can be deleted');
    assert.equal((await pub('/api/redeem', { code: g.groups[0].codes[0], device: 'dev-del' })).body.error, 'bad', 'a deleted code no longer exists');
    assert.equal((await pub('/api/redeem', { code: paid.code, device: 'tablet-1', platform: 'web' })).body.error, 'full', 'one code, one device by default');
    assert.equal((await pub('/api/redeem', { code: paid.code, device: 'phone-1', platform: 'android' })).status, 200, 'the same device can redeem its own code again');
    // refund withdraws everything the order unlocked
    assert.equal((await call(`/admin/api/orders/${o.id}/refund`, { method: 'POST' })).status, 200);
    assert.equal((await pub('/api/check', { lid: ol.lid, device: 'phone-1' })).body.ok, false, 'refund revokes');
    assert.equal((await pub('/api/redeem', { code: paid.code, device: 'phone-9' })).body.error, 'disabled');
    // a rejected order
    const o2 = (await pub('/api/orders', { device: 'phone-2', platform: 'android' })).body; await call(`/admin/api/orders/${o2.id}/reject`, { method: 'POST' });
    assert.equal((await pub(`/api/orders/${o2.id}/status`, { device: 'phone-2' })).body.status, 'rejected');

    // ---- 爱发电 without a token cannot be claimed (never trusted blindly)
    await call('/admin/api/settings', { method: 'PUT', body: { payMode: 'afdian' } });
    assert.equal((await pub('/api/afdian/claim', { tradeNo: '202611171234567890', device: 'x1' })).body.error, 'afdian-off');
    const hook = await call('/api/afdian/webhook', { method: 'POST', body: { ec: 200, data: { type: 'order', order: { out_trade_no: '202611171234567890', status: 2, total_amount: '28.00' } } }, admin: false });
    assert.deepEqual(hook.body, { ec: 200, em: '' }, 'webhook answers afdian in its format');
    assert.equal((await pub('/api/afdian/claim', { tradeNo: '202611171234567890', device: 'x1' })).body.error, 'afdian-off', 'an unsigned webhook alone does not create a paid order');
    assert.equal((await pub('/api/orders', { device: 'phone-3' })).body.error, 'afdian-off', 'no QR orders in 爱发电 mode, and no 爱发电 orders until it is set up');

    // ---- stats and settings
    const st = (await call('/admin/api/stats?days=7')).body;
    assert.equal(st.orders.paid, 0, 'refunded order no longer counts as paid'); assert.equal(st.orders.refunded, 1); assert.equal(st.daily.length, 7);
    assert.equal(st.unlocks, 1, 'only dev-c still holds an unlock'); assert.equal(st.codes.total, 10, '15 made, 5 deleted');
    const set = (await call('/admin/api/settings')).body; assert.equal(set.contact, '小红书 @碎碎清单'); assert.equal(set.hasQr, true);
    assert.equal((await call('/admin/api/settings', { method: 'PUT', body: { maxDevices: 99 } })).status, 400);
    // ---- 1.40 App 更新提醒: nothing until published; publish → /api/config carries it; withdraw → gone
    assert.equal((await call('/api/config', { admin: false })).body.update, null, 'no update notice by default');
    assert.equal((await call('/admin/api/settings', { method: 'PUT', body: { updVersion: 'abc' } })).status, 400, 'version must be numbers');
    assert.equal((await call('/admin/api/settings', { method: 'PUT', body: { updVersion: '1.40', updApk: 'https://evil.example/x.apk' } })).status, 400, 'download only from our site');
    assert.equal((await call('/admin/api/settings', { method: 'PUT', body: { updVersion: '1.40', updNotes: '1. 一键找回\n2. 看得清', updForce: 0 } })).status, 200);
    const upd = (await call('/api/config', { admin: false })).body.update;
    assert.equal(upd.version, '1.40'); assert.equal(upd.notes, '1. 一键找回\n2. 看得清'); assert.equal(upd.force, false); assert.equal(upd.apk, 'https://app.suisuiqingdan.com/suisui.apk');
    assert.ok((await call('/admin/api/settings')).body.price > 0, 'publishing leaves the prices alone');
    await call('/admin/api/settings', { method: 'PUT', body: { updVersion: '', updForce: 0 } });
    assert.equal((await call('/api/config', { admin: false })).body.update, null, 'withdrawn');

    // ---- rate limit on redeem guesses
    let limited = false; for (let i = 0; i < 9; i++) { const x = await pub('/api/redeem', { code: 'SUISUI-3333-3333-333' + (i % 8 + 2), device: 'guess' }); if (x.status === 429) { limited = true; break; } }
    assert.ok(limited, 'guessing codes gets rate limited (per device)');
    assert.equal((await pub('/api/redeem', { code: made.codes[2], device: 'honest-phone' })).status, 200, 'a right code from the same IP still works');

    // 1.37: Pro survives deleting and reinstalling the app (same phone = same hw, new app device id)
    const rmade = (await call('/admin/api/codes', { method: 'POST', body: { count: 2, maxDevices: 2, batch: '重装测试' } })).body; const c3 = rmade.codes[0];
    r = await pub('/api/redeem', { code: c3, device: 'inst-1', hw: 'phone-p', platform: 'android' }); assert.equal(r.status, 200);
    let rs = await pub('/api/restore', { device: 'inst-2', hw: 'phone-p', platform: 'android' });
    assert.equal(rs.body.found, true, 'reinstall finds its Pro'); const lic2 = await verify(rs.body.licence); assert.equal(lic2.dev, 'inst-2', 'licence now names the new install');
    assert.equal((await pub('/api/check', { lid: lic2.lid, device: 'inst-2' })).body.ok, true);
    assert.equal((await pub('/api/restore', { device: 'x', hw: 'other-phone' })).body.found, false, 'another phone gets nothing');
    assert.equal((await pub('/api/restore', { device: 'x' })).body.found, false, 'no hw, no restore');
    // re-entering the code after a reinstall moves the seat instead of using another (max 2 devices)
    await pub('/api/redeem', { code: c3, device: 'inst-3', hw: 'phone-p' }); await pub('/api/redeem', { code: c3, device: 'inst-4', hw: 'phone-p' });
    assert.equal((await pub('/api/redeem', { code: c3, device: 'other', hw: 'phone-q' })).status, 200, 'a second phone still fits');
    // an older unlock without hw gets it filled in by /api/check, then restores
    r = await pub('/api/redeem', { code: rmade.codes[1], device: 'old-dev', platform: 'android' }); const lo = await verify(r.body.licence);
    await pub('/api/check', { lid: lo.lid, device: 'old-dev', hw: 'phone-old' });
    assert.equal((await pub('/api/restore', { device: 'new-dev', hw: 'phone-old' })).body.found, true, 'backfilled hw restores');
    // ---- 1.30: one free trial per phone, even after reinstalling (new app device id, same hw)
    let t = await pub('/api/trial', { device: 'app-1', hw: 'phone-x', peek: true }); assert.equal(t.body.used, false, 'peek before: unused');
    t = await pub('/api/trial', { device: 'app-1', hw: 'phone-x', platform: 'android' }); assert.equal(t.body.started, true); const ends = t.body.ends;
    assert.ok(ends - Date.now() > 2.9 * 864e5 && ends - Date.now() < 3.1 * 864e5, '3 days');
    t = await pub('/api/trial', { device: 'app-2-after-reinstall', hw: 'phone-x' }); assert.equal(t.body.used, true, 'reinstall: already used'); assert.equal(t.body.ends, ends, 'same end date, not 3 new days');
    t = await pub('/api/trial', { device: 'app-3', hw: 'phone-x', peek: true }); assert.equal(t.body.used, true);
    t = await pub('/api/trial', { device: 'app-4', hw: 'phone-y' }); assert.equal(t.body.started, true, 'another phone gets its own trial');

    // ---- backup download is a SQLite file; password change signs other sessions out
    const bk = await fetch(BASE + '/admin/api/backup', { headers: { cookie } }); assert.equal(bk.status, 200); assert.equal(Buffer.from(await bk.arrayBuffer()).subarray(0, 15).toString(), 'SQLite format 3');
    const old = cookie; assert.equal((await call('/admin/api/password', { method: 'POST', body: { old: 'correct horse battery', password: 'a brand new password' } })).status, 200);
    const stale = await fetch(BASE + '/admin/api/stats', { headers: { cookie: old } }); assert.equal(stale.status, 401, 'old session is signed out');
    console.log('PASS: server — setup/login/CSRF, codes (redeem, device limit, restore, reset, disable, CSV), QR orders (confirm → licence, reject, refund revokes), afdian guarded, licences verify with WebCrypto, stats, rate limit, one trial per phone, Pro restore after reinstall, backup, password change');
  } catch (e) { console.error(log); throw e; } finally { proc.kill(); fs.rmSync(data, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
