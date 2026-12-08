const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await c.addInitScript(() => {
    const store = { raw: '' }; window.__native = store;
    window.SUISUI_DEMO = true;
    window.SuiSuiAndroid = { load: () => store.raw, save: j => { store.raw = j; return true; }, notificationsAllowed: () => true, isLockMode: () => true,
      permissions: () => '{}', unlock: o => { store.unlocked = o; }, version: () => 't' };
  });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: '/tmp/lock1.png' });
  await p.tap('#lock-add-open');
  await p.waitForTimeout(300);
  await p.locator('[data-lk-group]').nth(1).tap();
  await p.fill('#lock-add-input', '买牛奶');
  // panel sits at the top, clear of a keyboard taking the lower half
  const top = await p.locator('#lock-add-input').boundingBox(); assert.ok(top.y + top.height < 844 / 2, 'input in the upper half');
  await p.locator('[data-lk-repeat=daily]').tap();
  await p.locator('[data-lk-time="21:00"]').tap();
  await p.locator('[data-lk-ring="1"]').tap();
  await p.locator('[data-lk-dur="25"]').tap();
  await p.locator('[data-lk-durring="1"]').tap();
  await p.screenshot({ path: '/tmp/lock2.png' });
  await p.press('#lock-add-input', 'Enter');
  await p.waitForTimeout(400);
  const saved = await p.evaluate(() => JSON.parse(window.__native.raw).tasks.find(t => t.title === '买牛奶'));
  assert.ok(saved, 'saved'); assert.equal(saved.repeat, 'daily'); assert.equal(saved.time, '21:00'); assert.equal(saved.ring, true); assert.equal(saved.duration, 25); assert.equal(saved.durRing, true);
  assert.equal(await p.evaluate(() => window.__native.unlocked), undefined, 'did not unlock');
  assert.ok(await p.locator('#activity-list').textContent().then(t => t.includes('买牛奶')), 'on lock card');
  await p.screenshot({ path: '/tmp/lock3.png' });
  console.log('lock add ok', saved.group, errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
