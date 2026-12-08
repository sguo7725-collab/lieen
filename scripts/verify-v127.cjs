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
      permissions: () => JSON.stringify({ killedAt: store.killedAt || 0, notifications: true, overlay: true, brand: 'vivo', battery: true, fullScreen: true, widget: false, widgetPinnable: true }),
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
  // 1.28: 锁定后台 step with vivo instructions, confirmed by hand
  assert.match(await page.textContent('#setup-recents-copy'), /往下拉/);
  await page.click('#setup-recents button');
  assert.equal(await page.evaluate(() => document.getElementById('setup-recents').classList.contains('done')), true, 'recents ticked');
  // the phone killed the lock view: a notice once (lock view on), and the step asks again
  await page.evaluate(() => { document.getElementById('android-setup').close(); document.getElementById('toast').hidden = true; window.__native.killedAt = Date.now(); });
  const lockOn = await page.evaluate(() => JSON.parse(window.__native.raw).settings.lockScreen);
  if (!lockOn) await page.evaluate(() => document.getElementById('lockscreen-toggle').click());
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('toast').hidden = true; window.suisuiAndroidResume(); });
  assert.match(await page.textContent('#toast-message'), /清掉/, 'kill notice');
  assert.equal(await page.textContent('#undo-button'), '去设置');
  await page.evaluate(() => { document.getElementById('toast').hidden = true; window.suisuiAndroidResume(); });
  assert.equal(await page.isVisible('#toast'), false, 'notice only once');
  await page.evaluate(() => document.getElementById('open-android-setup').click());
  assert.equal(await page.evaluate(() => document.getElementById('setup-recents').classList.contains('done')), false, 'recents asks again');
  assert.deepEqual(errors, []);
  console.log('v1.27/1.28 setup ok');
  await browser.close();
})().catch(async e => { console.error(e); await browser?.close(); process.exit(1); });
