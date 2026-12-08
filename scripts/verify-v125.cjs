// 1.25 bug fixes: long-press drag to reorder groups; Android guide — Xiaomi 锁屏显示/后台弹出 status, 自启动 step,
// and the 放到桌面 fallback when the launcher shows no dialog.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
let browser;
(async () => {
  browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    const store = { raw: sessionStorage.getItem('native') || '', lock: false, bg: true, auto: 0, pins: 0 };
    window.__native = store;
    window.SuiSuiAndroid = {
      load: () => store.raw, save: json => { store.raw = json; sessionStorage.setItem('native', json); return true; },
      notificationsAllowed: () => true, isLockMode: () => false,
      permissions: () => JSON.stringify({ notifications: true, overlay: true, brand: 'Xiaomi', battery: true, fullScreen: true, widget: false, widgetPinnable: true, miuiLockShow: store.lock, miuiBgStart: store.bg }),
      requestBatteryExemption: () => {}, openFullScreenSettings: () => {}, openOverlaySettings: () => {},
      pinWidget: () => { store.pins++; return true; }, // MIUI: accepted, but no dialog ever appears
      openAppPermissions: () => { store.lock = true; }, openAutoStart: () => { store.auto++; },
      unlock: () => {}, requestNotificationPermission: () => {}, openNotificationSettings: () => {}, exportBackup: () => {}, version: () => 'test'
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'networkidle' });

  // --- Android guide
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('open-android-setup').click(); });
  await page.waitForSelector('#android-setup[open]');
  assert.equal(await page.isVisible('#setup-autostart'), true, '自启动 row shows on Xiaomi');
  assert.match(await page.textContent('#setup-brand-copy'), /还没打开：锁屏显示/);
  assert.equal(await page.evaluate(() => document.getElementById('setup-brand').classList.contains('done')), false);
  await page.click('#setup-autostart button');
  assert.equal(await page.evaluate(() => window.__native.auto), 1, 'autostart page opened');
  await page.click('#setup-brand button');
  await page.evaluate(() => window.suisuiAndroidResume());
  assert.equal(await page.evaluate(() => document.getElementById('setup-brand').classList.contains('done')), true, 'brand row ticks once both switches are on');
  // widget: accepted but never added -> by-hand steps after a few seconds
  await page.evaluate(() => { document.getElementById('setup-widget').hidden = false; });
  await page.click('#setup-widget button');
  await page.waitForTimeout(4300);
  assert.match(await page.textContent('#setup-widget-copy'), /没弹出添加框/);
  assert.equal(await page.textContent('#setup-widget button'), '再试一次');
  await page.evaluate(() => document.getElementById('android-setup').close());

  // --- group drag
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
  await page.locator('.nav-button[data-view=settings]').click(); await page.locator('[data-settings-page=list]').click();
  await page.waitForSelector('.group-row');
  const before = await page.$$eval('.group-row', rs => rs.map(r => r.dataset.groupId));
  assert.ok(before.length >= 2, 'has groups');
  const box = await page.locator('.group-row .group-head').first().boundingBox();
  const second = await page.locator('.group-row').nth(1).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => !!document.querySelector('.group-row.is-dragging')), true, 'long press lifts the row');
  for (let i = 1; i <= 10; i++) { await page.mouse.move(x, y + (second.height * 1.3) * i / 10); await page.waitForTimeout(16); }
  await page.mouse.up();
  await page.waitForTimeout(450);
  const after = await page.$$eval('.group-row', rs => rs.map(r => r.dataset.groupId));
  assert.deepEqual(after.slice(0, 2), [before[1], before[0]], 'first two groups swapped');
  const saved = await page.evaluate(() => JSON.parse(window.__native.raw).groups.map(g => g.id));
  assert.deepEqual(saved.slice(0, 2), [before[1], before[0]], 'order saved');
  assert.equal(await page.evaluate(() => !!document.querySelector('.group-row.is-open')), false, 'long press did not open the editor');
  // a quick tap still opens the editor
  await page.locator('.group-row .group-head').first().click();
  assert.equal(await page.evaluate(() => !!document.querySelector('.group-row.is-open')), true, 'tap still opens editor');
  assert.deepEqual(errors, []);
  console.log('v1.25 fixes ok');
  await browser.close();
})().catch(async e => { console.error(e); await browser?.close(); process.exit(1); });
