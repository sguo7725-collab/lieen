// Real checkout against the real backend: starts server/index.mjs, points the app at it (release config: no free Pro),
// then in Chromium: 扫码付款 order → confirmed in the admin API → the app's poll turns Pro on → reload keeps it (licence
// verified offline) → a forged licence is refused → 兑换码 on a second device → device limit message → refund withdraws.
// Needs the app server (npm start) like the other tests; LOCKTODO_URL points at it.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const PORT = 8890 + Math.floor(Math.random() * 90), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-pay-'));

(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const token = /设置口令是\s+(\S+)/.exec(log)[1];
  let cookie = '';
  const admin = async (p, method = 'GET', body) => { const r = await fetch(SERVER + p, { method, headers: { 'x-suisui-admin': '1', 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; return r.json(); };
  const browser = await chromium.launch(launchOptions);
  try {
    await admin('/admin/api/setup', 'POST', { token, password: 'pay test password' });
    await admin('/admin/api/settings', 'PUT', { payMode: 'qr', price: 2990, listPrice: 3990, contact: '测试联系人', maxDevices: 2 });
    const png = fs.readFileSync(path.join(__dirname, '..', 'app', 'icons', 'icon-192.png'));
    await fetch(SERVER + '/admin/api/qr', { method: 'POST', headers: { 'x-suisui-admin': '1', 'content-type': 'image/png', cookie }, body: png });
    // 1.25: 月付 needs its own fixed-amount code; without it the app only sells 永久
    await fetch(SERVER + '/admin/api/qr?plan=month', { method: 'POST', headers: { 'x-suisui-admin': '1', 'content-type': 'image/png', cookie }, body: png });
    const { publicKey } = await admin('/admin/api/app-config');
    const release = { freeForTesters: false, server: SERVER, publicKey };

    const device = async (hw = '') => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await ctx.addInitScript(([cfg, hw]) => { window.SUISUI_PRO_CONFIG = cfg; if (hw) window.__suisuiTestHw = hw; }, [release, hw]);
      const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '/?view=settings', { waitUntil: 'networkidle' });
      return { ctx, page, errors };
    };
    const isPro = page => page.evaluate(() => window.SuiSuiPro.isPro());

    // ---- phone A pays by QR
    const A = await device('phone-A-hw');
    assert.equal(await isPro(A.page), false, 'release build starts without Pro');
    await A.page.evaluate(() => window.SuiSuiPro.open()); await A.page.locator('#pro-buy').waitFor();
    assert.match(await A.page.locator('#pro-buy').textContent(), /^开通 Pro · ¥6\.90?$/, 'with a monthly plan the button leads with the monthly price');
    assert.equal(await A.page.locator('.pro-month').count(), 0, 'no extra monthly line under the price');
    await A.page.locator('#pro-buy').click();
    await A.page.locator('#pro-start-qr').waitFor();
    assert.equal(await A.page.locator('.pro-plan.on').getAttribute('data-plan'), 'month', 'checkout opens on 月付');
    await A.page.screenshot({ path: require('path').resolve(__dirname, '../test-results/pay-plans-month-first.png') });
    await A.page.locator('[data-plan=life]').click();
    assert.match(await A.page.locator('.pro-plans').textContent(), /¥29\.9/, 'price comes from the server');
    assert.match(await A.page.locator('#pro-pay').textContent(), /测试联系人/, 'contact from the server is shown');
    await A.page.locator('#pro-start-qr').click();
    await A.page.locator('#pro-qr-img').waitFor();
    assert.ok(await A.page.locator('#pro-qr-img').evaluate(i => i.decode().then(() => i.naturalWidth > 0)), 'the uploaded QR shows');
    const orderId = (await A.page.locator('.pro-order-id b').textContent()).trim(); assert.match(orderId, /^S[2-9A-Z]{6}$/);
    await A.page.locator('#pro-paid').click();
    await A.page.locator('.pro-pay-wait').waitFor();
    const orders = await admin('/admin/api/orders?status=pending'); assert.equal(orders[0].id, orderId, 'the order is waiting in the admin page');
    // 1.23: a waiting order never hides the code field — 改用兑换码 in the waiting view, and 已有兑换码 goes straight to it
    assert.equal(await A.page.locator('#pro-use-code').isVisible(), true, 'the waiting view offers 改用兑换码');
    await A.page.locator('#pro-use-code').click();
    assert.equal(await A.page.locator('#pro-pay-code').isVisible(), true, '改用兑换码 shows the code field');
    await A.page.evaluate(() => window.SuiSuiPro.openPay('code'));
    assert.equal(await A.page.locator('#pro-pay-code').isVisible(), true, '已有兑换码 opens the code field even with an order waiting');
    await A.page.evaluate(() => window.SuiSuiPro.openPay());
    await A.page.locator('.pro-pay-wait').waitFor();
    await admin(`/admin/api/orders/${orderId}/confirm`, 'POST');
    await A.page.locator('.pro-pay-done').waitFor({ timeout: 9000 });
    assert.equal(await isPro(A.page), true, 'confirmed in the admin page → Pro on the phone');
    const code = (await A.page.locator('.pro-pay-code-box b').textContent()).trim(); assert.match(code, /^SUISUI-/, 'the buyer sees their code for other devices');
    await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(400);
    assert.equal(await isPro(A.page), true, 'Pro survives a restart (licence verified on the device)');

    // ---- 1.37: the app deleted and installed again on phone A (all app data gone, new device id, same phone): Pro comes back
    const reinstalled = await device('phone-A-hw');
    await reinstalled.page.waitForTimeout(1500);
    assert.equal(await isPro(reinstalled.page), true, 'reinstall on the same phone restores Pro by itself');
    await reinstalled.ctx.close();
    await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(800);
    // ---- 1.22 (user's rule): Pro belongs to the phone that paid, not to the install package or the data.
    // phone 'copied' installs the same package and even gets ALL of A's stored data (as if copied over): still no Pro
    const aData = await A.page.evaluate(() => localStorage.getItem('suisui-locktodo-v1'));
    const copied = await device();
    await copied.page.evaluate(d => localStorage.setItem('suisui-locktodo-v1', d), aData);
    await copied.page.reload({ waitUntil: 'networkidle' }); await copied.page.waitForTimeout(600);
    assert.notEqual(await copied.page.evaluate(() => localStorage.getItem('suisui-device')), await A.page.evaluate(() => localStorage.getItem('suisui-device')), 'each install has its own device id');
    assert.equal(await isPro(copied.page), false, "A's licence copied to another phone does not unlock Pro there");
    // …and importing A's backup on a fresh phone brings the tasks, not the Pro
    const fresh = await device();
    const backup = JSON.parse(aData); backup.app = 'suisui'; backup.version = 2;
    await fresh.page.setInputFiles('#import-file', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await fresh.page.locator('#import-replace').waitFor();
    await fresh.page.evaluate(() => { const c = document.querySelector('#import-settings'); if (!c.checked) c.click(); });
    await fresh.page.locator('#import-replace').click(); await fresh.page.waitForTimeout(500);
    assert.equal(await fresh.page.evaluate(() => JSON.parse(localStorage.getItem('suisui-locktodo-v1')).tasks.length), JSON.parse(aData).tasks.length, 'the backup was imported (tasks came along)');
    assert.equal(await isPro(fresh.page), false, "importing A's backup does not unlock Pro");
    assert.equal(await fresh.page.evaluate(() => !!JSON.parse(localStorage.getItem('suisui-locktodo-v1') || '{}').settings?.pro?.licence), false, 'the imported backup did not bring a licence along');
    // a test-only offline code (the old preview checksum) is refused in a release build
    assert.equal(await fresh.page.evaluate(() => window.SuiSuiPro.redeem(window.SuiSuiPro.demoCode)), false, 'the preview demo code does nothing in a release build');
    assert.equal(await isPro(fresh.page), false);
    await copied.ctx.close(); await fresh.ctx.close();

    // a forged licence (tampered body) is refused at start
    await A.page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('suisui-locktodo-v1')); const [b, s] = raw.settings.pro.licence.split('.'); const body = JSON.parse(atob(b.replace(/-/g, '+').replace(/_/g, '/'))); body.dev = 'someone-else'; raw.settings.pro.licence = btoa(JSON.stringify(body)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') + '.' + s; localStorage.setItem('suisui-locktodo-v1', JSON.stringify(raw)); });
    await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(600);
    assert.equal(await isPro(A.page), false, 'a tampered licence does not unlock Pro');
    // owned:true without any licence is not Pro either
    await A.page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('suisui-locktodo-v1')); raw.settings.pro = { owned: true, restoreAt: Date.now(), trialPeekAt: Date.now() }; localStorage.setItem('suisui-locktodo-v1', JSON.stringify(raw)); });
    await A.page.reload({ waitUntil: 'networkidle' }); assert.equal(await isPro(A.page), false, 'owned:true alone is not enough');
    // the same code brings it back on the same phone (restore)
    await A.page.evaluate(() => window.SuiSuiPro.openPay());
    await A.page.locator('#pro-pay-code').fill(code); await A.page.locator('#pro-pay-redeem button[type=submit]').click();
    await A.page.locator('.pro-pay-done').waitFor({ timeout: 6000 }); assert.equal(await isPro(A.page), true, 'the code restores Pro on the same phone');

    // ---- tablet B uses the code; phone C hits the device limit (2)
    const B = await device();
    await B.page.evaluate(() => window.SuiSuiPro.openPay());
    await B.page.locator('#pro-pay-code').fill(code.toLowerCase()); await B.page.locator('#pro-pay-redeem button[type=submit]').click();
    await B.page.locator('.pro-pay-done').waitFor({ timeout: 6000 }); assert.equal(await isPro(B.page), true);
    const C = await device();
    await C.page.evaluate(() => window.SuiSuiPro.openPay());
    await C.page.locator('#pro-pay-code').fill(code); await C.page.locator('#pro-pay-redeem button[type=submit]').click();
    await C.page.locator('.pro-pay-note.is-error').waitFor({ timeout: 6000 });
    assert.match(await C.page.locator('.pro-pay-note').textContent(), /设备已满/, 'device limit is explained');
    await C.page.locator('#pro-pay-code').fill('SUISUI-2222-3333-4444'); await C.page.locator('#pro-pay-redeem button[type=submit]').click();
    await C.page.waitForTimeout(800); assert.match(await C.page.locator('.pro-pay-note').textContent(), /不存在/, 'a wrong code says so');
    assert.equal(await isPro(C.page), false);

    // ---- 1.23: a 30-day code: Pro with an end date, shown on the Pro page; past the end it switches off by itself
    const made = await admin('/admin/api/codes', 'POST', { count: 1, maxDevices: 1, proDays: 30, batch: '30 天测试' });
    assert.equal(made.proDays, 30, 'the admin made a 30-day code');
    const D = await device();
    await D.page.evaluate(() => window.SuiSuiPro.openPay('code'));
    await D.page.locator('#pro-pay-code').fill(made.codes[0]); await D.page.locator('#pro-pay-redeem button[type=submit]').click();
    await D.page.locator('.pro-pay-done').waitFor({ timeout: 6000 });
    assert.match(await D.page.locator('.pro-pay-done').textContent(), /Pro 已开通 30 天/, 'the done screen says how long');
    assert.equal(await isPro(D.page), true);
    await D.page.evaluate(() => { window.SuiSuiPro.closePay(); window.SuiSuiPro.open(); });
    await D.page.locator('#pro-left').waitFor();
    assert.match(await D.page.locator('#pro-left').textContent(), /Pro还剩 30 天.*到期/, 'the Pro page shows the time left and the end day');
    await D.page.locator('.pro-buy').scrollIntoViewIfNeeded(); await D.page.waitForTimeout(400);
    await D.page.screenshot({ path: require('path').resolve(__dirname, '../test-results/pay-timed-pro.png') });
    assert.equal(await D.page.locator('#pro-buy').count(), 1, 'a timed Pro can still be bought for good');
    assert.equal(await D.page.locator('#pro-trial').count(), 0, 'no trial offer while Pro is on');
    const listed = (await admin('/admin/api/codes?status=used')).list.find(c => c.display === made.codes[0]);
    assert.equal(listed.pro_days, 30, 'the admin lists it as a 30-day code');
    // the end is signed into the licence: 31 days later the phone has no Pro, even offline
    await D.page.evaluate(() => { const real = Date.now; Date.now = () => real() + 31 * 864e5; });
    assert.equal(await isPro(D.page), false, 'past its end the timed Pro is off');
    // a permanent code (A's from the order) shows no countdown
    await A.page.evaluate(() => window.SuiSuiPro.open()); await A.page.waitForTimeout(300);
    assert.equal(await A.page.locator('#pro-left').count(), 0, 'Pro for good shows no time left');
    await A.page.evaluate(() => window.SuiSuiPro.closePay?.());

    // ---- 1.23: 月度 plan (¥6.9 / 30 days), no payment note; a second month adds on to the first
    const M = await device();
    await M.page.evaluate(() => window.SuiSuiPro.openPay());
    await M.page.locator('[data-plan=month]').waitFor();
    assert.match(await M.page.locator('.pro-plans').textContent(), /月付[\s\S]*¥6\.9[\s\S]*永久[\s\S]*¥29\.9/, 'monthly first, then lifetime');
    await M.page.locator('[data-plan=month]').click();
    assert.match(await M.page.locator('#pro-start-qr').textContent(), /¥6\.9/, 'the pay button follows the plan');
    await M.page.screenshot({ path: require('path').resolve(__dirname, '../test-results/pay-plans.png') });
    await M.page.locator('#pro-start-qr').click();
    await M.page.locator('#pro-paid').waitFor();
    assert.doesNotMatch(await M.page.locator('.pro-pay-howto').textContent(), /备注中填写/, 'no payment note needed');
    await M.page.locator('.pro-pay-card').evaluate(c => c.scrollTop = c.scrollHeight); await M.page.waitForTimeout(300); await M.page.screenshot({ path: require('path').resolve(__dirname, '../test-results/pay-qr-nonote.png') });
    const mId = (await M.page.locator('.pro-order-id b').textContent()).trim();
    await M.page.locator('#pro-paid').click(); await M.page.waitForTimeout(500);
    let mo = (await admin('/admin/api/orders?status=pending')).find(o => o.id === mId);
    assert.equal(mo.plan, 'month'); assert.equal(mo.amount, 690, 'a ¥6.9 monthly order'); assert.ok(mo.claimed_at, 'the time they said they paid is recorded');
    await admin(`/admin/api/orders/${mId}/confirm`, 'POST');
    await M.page.locator('.pro-pay-done').waitFor({ timeout: 9000 });
    assert.equal(await isPro(M.page), true);
    const end1 = await M.page.evaluate(() => JSON.parse(atob(JSON.parse(localStorage.getItem('suisui-locktodo-v1')).settings.pro.licence.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).exp);
    assert.ok(Math.abs(end1 - Date.now() - 30 * 864e5) < 60e3, 'a month = 30 days from now');
    // buy another month before it ends: the new 30 days start where the first ends
    await M.page.evaluate(() => { window.SuiSuiPro.closePay(); window.SuiSuiPro.openPay(); });
    await M.page.locator('[data-plan=month]').click(); await M.page.locator('#pro-start-qr').click();
    await M.page.locator('#pro-paid').waitFor(); const m2 = (await M.page.locator('.pro-order-id b').textContent()).trim();
    await M.page.locator('#pro-paid').click(); await admin(`/admin/api/orders/${m2}/confirm`, 'POST');
    await M.page.locator('.pro-pay-done').waitFor({ timeout: 9000 });
    const end2 = await M.page.evaluate(() => JSON.parse(atob(JSON.parse(localStorage.getItem('suisui-locktodo-v1')).settings.pro.licence.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).exp);
    assert.ok(Math.abs(end2 - end1 - 30 * 864e5) < 60e3, 'the second month adds on to the first');

    // ---- refund: B's next check turns Pro off
    await admin(`/admin/api/orders/${orderId}/refund`, 'POST');
    await B.page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('suisui-locktodo-v1')); raw.settings.pro.checkedAt = 0; localStorage.setItem('suisui-locktodo-v1', JSON.stringify(raw)); });
    await B.page.reload({ waitUntil: 'networkidle' }); await B.page.waitForTimeout(1200);
    assert.equal(await isPro(B.page), false, 'a refunded order is withdrawn on the next check');

    // ---- offline: a licensed phone keeps Pro without the server
    proc.kill(); await new Promise(r => setTimeout(r, 300));
    await A.page.reload({ waitUntil: 'networkidle' }); await A.page.waitForTimeout(500);
    // A was refunded too, but has not checked in yet (checked recently), so it keeps working until it can ask
    assert.equal(await isPro(A.page), true, 'Pro works offline from the signed licence');
    await A.page.evaluate(() => window.SuiSuiPro.openPay()); await A.page.waitForTimeout(300);
    for (const d of [A, B, C, D, M]) assert.deepEqual(d.errors, []);
    console.log('PASS: checkout — QR order confirmed in admin unlocks the phone, licence survives restart and works offline, forged/owned-only refused, code restores, second device, device limit, wrong code, refund withdraws');
  } catch (e) { console.error(log.slice(-2000)); throw e; } finally { await browser.close(); proc.kill(); fs.rmSync(data, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
