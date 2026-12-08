// 1.27: phones that can't report 锁屏显示/后台弹出/自启动 (vivo) — steps can be confirmed by hand; vivo widget = manual steps.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
let browser;
(async () => {
  browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    const store = { raw: sessionStorage.getItem('native') || '', perms: 0, auto: 0, pins: 0 };
    window.__native = store;
    window.SuiSuiAndroid = {
      load: () => store.raw, save: json => { store.raw = json; sessionStorage.setItem('native', json); return true; },
      notificationsAllowed: () => true, isLockMode: () => false,
      permissions: () => JSON.stringify({ notifications: true, overlay: true, brand: 'vivo', battery: true, fullScreen: true, widget: false, widgetPinnable: true }),
      requestBatteryExemption: () => {}, openFullScreenSettings: () => {}, openOverlaySettings: () => {},
      pinWidget: () => { store.pins++; return true; },
      openAppPermissions: () => { store.perms++; }, openAutoStart: () => { store.auto++; },
      unlock: () => {}, requestNotificationPermission: () => {}, openNotificationSettings: () => {}, exportBackup: () => {}, version: () => 'test'
    };
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('open-android-setup').click(); });
  await page.waitForSelector('#android-setup[open]');
  const btn = id => page.textContent(`#setup-${id} button`);
  assert.equal(await btn('brand'), '去开启');
  assert.match(await page.textContent('#setup-brand-copy'), /我已打开/);
  await page.click('#setup-brand button');
  assert.equal(await page.evaluate(() => window.__native.perms), 1, 'opened the page');
  await page.waitForTimeout(900);
  assert.equal(await btn('brand'), '我已打开');
  await page.click('#setup-brand button');
  assert.equal(await page.evaluate(() => window.__native.perms), 1, 'confirm does not reopen');
  assert.equal(await page.evaluate(() => document.getElementById('setup-brand').classList.contains('done')), true, 'brand ticked');
  await page.click('#setup-autostart button'); await page.waitForTimeout(900);
  await page.click('#setup-autostart button');
  assert.equal(await page.evaluate(() => document.getElementById('setup-autostart').classList.contains('done')), true, 'autostart ticked');
  // remembered after reopening
  await page.evaluate(() => { document.getElementById('android-setup').close(); document.getElementById('open-android-setup').click(); });
  assert.equal(await page.evaluate(() => document.getElementById('setup-brand').classList.contains('done')), true, 'kept');
  // vivo widget: no one-tap, steps right away
  await page.evaluate(() => { document.getElementById('setup-widget').hidden = false; });
  assert.equal(await btn('widget'), '怎么添加');
  await page.click('#setup-widget button');
  assert.equal(await page.evaluate(() => window.__native.pins), 0);
  assert.match(await page.textContent('#setup-widget-copy'), /长按/);
  assert.deepEqual(errors, []);
  console.log('v1.27 setup ok');
  await browser.close();
})().catch(async e => { console.error(e); await browser?.close(); process.exit(1); });
