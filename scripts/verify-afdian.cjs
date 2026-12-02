// 1.23 爱发电 automatic unlock, end to end against the real server and a stand-in for afdian's open API:
// 月付 / 永久 → 去爱发电付款 opens afdian's pay page carrying our order (custom_order_id) → afdian has the paid order →
// the app, just by waiting, turns Pro on (no confirm in the admin page, no order number typed). Webhook path, a too-small
// payment, another creator plan and a paid order bought for 3 months are checked too.
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const PORT = 8700 + Math.floor(Math.random() * 80), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-afdian-'));
const LIFE = 'a'.repeat(32), MONTH = 'b'.repeat(32), OTHER = 'c'.repeat(32);

// ---- stand-in afdian: query-order answers from `paid`; checks the signature fields are there
const paid = []; let asked = 0;
const fake = http.createServer((req, res) => {
  let raw = ''; req.on('data', d => { raw += d; }); req.on('end', () => {
    const b = raw ? JSON.parse(raw) : {}; res.setHeader('content-type', 'application/json');
    if (!(b.user_id === 'u123' && b.sign && b.ts && b.params)) return res.end(JSON.stringify({ ec: 400, em: 'sign' }));
    const p = JSON.parse(b.params);
    if (req.url === '/api/open/ping') return res.end(JSON.stringify({ ec: 200, em: 'pong' }));
    if (req.url === '/api/open/query-order') { asked++; const list = p.out_trade_no ? paid.filter(o => o.out_trade_no === p.out_trade_no) : paid.slice().reverse();
      return res.end(JSON.stringify({ ec: 200, em: '', data: { list, total_count: list.length, total_page: 1 } })); }
    res.statusCode = 404; res.end('{}');
  });
});
let trade = 0;
const pay = (custom, plan, amount, month = 1) => { const o = { out_trade_no: '2026120200000' + String(++trade).padStart(5, '0'), custom_order_id: custom, user_id: 'buyer', plan_id: plan, month, total_amount: amount, show_amount: amount, status: 2, remark: '', product_type: 0 }; paid.push(o); return o; };

(async () => {
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const AFD = `http://127.0.0.1:${fake.address().port}`;
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1', AFDIAN_API: AFD } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const token = /设置口令是\s+(\S+)/.exec(log)[1];
  let cookie = '';
  const admin = async (p, method = 'GET', body) => { const r = await fetch(SERVER + p, { method, headers: { 'x-suisui-admin': '1', 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined }); const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0]; return r.json(); };
  const browser = await chromium.launch(launchOptions);
  try {
    await admin('/admin/api/setup', 'POST', { token, password: 'afdian test password' });
    await admin('/admin/api/settings', 'PUT', { payMode: 'afdian', price: 2990, monthPrice: 690, maxDevices: 1, afdianUserId: 'u123', afdianToken: 'tok', afdianUrl: `https://afdian.com/order/create?plan_id=${LIFE}&product_type=0`, afdianMonthUrl: MONTH });
    assert.equal((await admin('/admin/api/afdian/test', 'POST')).ok, true, '测试连接 reaches afdian');
    const cfg = await (await fetch(SERVER + '/api/config')).json();
    assert.equal(cfg.pay.afdianAuto, true); assert.equal(cfg.pay.afdianMonth, true);
    const { publicKey } = await admin('/admin/api/app-config');
    const release = { freeForTesters: false, server: SERVER, publicKey };
    const device = async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await ctx.addInitScript(c => { window.SUISUI_PRO_CONFIG = c; }, release);
      const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '/?view=settings', { waitUntil: 'networkidle' });
      return { ctx, page, errors };
    };
    const isPro = page => page.evaluate(() => window.SuiSuiPro.isPro());
    const startPay = async (page, plan) => {
      await page.evaluate(() => window.SuiSuiPro.open()); await page.locator('#pro-buy').waitFor();
      await page.locator('#pro-buy').click(); await page.locator('#pro-start-afdian').waitFor();
      await page.locator(`[data-plan=${plan}]`).click();
      const [tab] = await Promise.all([page.context().waitForEvent('page'), page.locator('#pro-start-afdian').click()]);
      await page.locator('.pro-pay-wait').waitFor();
      await tab.close(); // (the real afdian.com is not reachable here; the link the app opened is on the waiting view)
      return new URL(await page.locator('#pro-afdian-open').getAttribute('href'));
    };

    // ---- A: 月付, afdian has the order (no webhook): the app's own waiting finds it
    const A = await device();
    assert.match(await (await A.page.evaluate(() => window.SuiSuiPro.open()), A.page.locator('#pro-buy')).textContent(), /^开通 Pro · ¥6\.90?$/, 'with an afdian 月付 plan the button leads with ¥6.9');
    await A.page.evaluate(() => document.getElementById('pro-page')?.querySelector('.pro-x, [aria-label=关闭]')?.click());
    const ua = await startPay(A.page, 'month');
    assert.equal(ua.searchParams.get('plan_id'), MONTH, 'the 月付 plan opens'); const idA = ua.searchParams.get('custom_order_id'); assert.match(idA, /^S[2-9A-Z]{6}$/, 'carrying our order');
    assert.match(await A.page.locator('.pro-pay-wait').textContent(), /自动开通/);
    await A.page.screenshot({ path: path.resolve(__dirname, '../test-results/afdian-waiting.png') });
    assert.equal((await admin('/admin/api/stats?days=7')).orders.pending, 0, 'an unpaid afdian order is not something to confirm');
    pay(idA, MONTH, '6.90');
    await A.page.locator('.pro-pay-done').waitFor({ timeout: 20000 });
    assert.equal(await isPro(A.page), true, 'paid on afdian → Pro without anyone confirming');
    assert.match(await A.page.locator('.pro-pay-done').textContent(), /30 天/, '月付 = 30 days');
    await A.page.screenshot({ path: path.resolve(__dirname, '../test-results/afdian-done.png') });

    // ---- B: 永久 via the webhook; then a reload keeps it
    const B = await device();
    const ub = await startPay(B.page, 'life'); assert.equal(ub.searchParams.get('plan_id'), LIFE); const idB = ub.searchParams.get('custom_order_id');
    const o = pay(idB, LIFE, '29.90');
    const hook = await (await fetch(SERVER + '/api/afdian/webhook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ec: 200, data: { type: 'order', order: o } }) })).json();
    assert.equal(hook.ec, 200, 'webhook answered as afdian expects');
    const all = await admin('/admin/api/orders'); const row = all.find(x => x.id === idB && x.status === 'paid'); if (!row) console.log(idB, JSON.stringify(all.map(x => [x.id, x.status, x.plan, x.amount, x.ext_no]))); assert.ok(row, 'webhook marked our order paid'); assert.equal(row.channel, 'afdian');
    await B.page.locator('.pro-pay-done').waitFor({ timeout: 20000 });
    assert.match(await B.page.locator('.pro-pay-done').textContent(), /感谢支持/, '永久 has no end date');
    await B.page.reload({ waitUntil: 'networkidle' }); assert.equal(await isPro(B.page), true, 'kept after a reload');

    // ---- C: paid too little → still waiting; D: another plan of the creator → not ours; E: 月付 × 3 = 90 days
    const C = await device(); const idC = (await startPay(C.page, 'life')).searchParams.get('custom_order_id');
    pay(idC, LIFE, '1.00'); await C.page.waitForTimeout(8000);
    assert.equal(await isPro(C.page), false, 'too small a payment does not unlock');
    const D = await device(); const idD = (await startPay(D.page, 'life')).searchParams.get('custom_order_id');
    pay(idD, OTHER, '29.90'); await D.page.waitForTimeout(8000);
    assert.equal(await isPro(D.page), false, 'another plan of the creator does not unlock');
    const E = await device(); const idE = (await startPay(E.page, 'month')).searchParams.get('custom_order_id');
    pay(idE, MONTH, '20.70', 3);
    await E.page.locator('.pro-pay-done').waitFor({ timeout: 20000 });
    assert.match(await E.page.locator('.pro-pay-done').textContent(), /(89|90) 天/, '3 months of 月付 = 90 days');

    for (const x of [A, B, C, D, E]) assert.deepEqual(x.errors, []);
    console.log(`PASS: 爱发电 auto-unlock — 月付 found by the app's waiting (${asked} lookups), 永久 by webhook, kept after reload; too-small payment and another plan refused; 月付 × 3 = 90 days`);
  } finally { await browser.close(); proc.kill(); fake.close(); }
})().catch(e => { console.error(e); process.exit(1); });
