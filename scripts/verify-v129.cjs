// 1.29: the Android guide is two steps (系统权限 walk-through + 手机自带的限制) plus the optional desktop card.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
let browser;
(async () => {
  browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await context.addInitScript(() => {
    const st = { raw: sessionStorage.getItem('native') || '', opened: [], overlay: false, battery: false, fullScreen: false, lock: false, killedAt: 0 };
    window.__native = st;
    window.SuiSuiAndroid = {
      load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('native', j); return true; },
      notificationsAllowed: () => true, isLockMode: () => false,
      permissions: () => JSON.stringify({ notifications: true, overlay: st.overlay, battery: st.battery, fullScreen: st.fullScreen, needsFullScreenSetting: true, brand: 'Xiaomi', widget: false, widgetPinnable: true, miuiLockShow: st.lock, miuiBgStart: st.lock, killedAt: st.killedAt }),
      openOverlaySettings: () => { st.opened.push('overlay'); st.overlay = true; },
      requestBatteryExemption: () => { st.opened.push('battery'); /* user declines */ },
      openFullScreenSettings: () => { st.opened.push('fullscreen'); st.fullScreen = true; },
      requestNotificationPermission: () => st.opened.push('notify'),
      openAppPermissions: () => { st.opened.push('perm'); st.lock = true; }, openAutoStart: () => st.opened.push('auto'),
      pinWidget: () => { st.opened.push('pin'); return true; },
      unlock: () => {}, openNotificationSettings: () => {}, exportBackup: () => {}, version: () => 't'
    };
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('open-android-setup').click(); });
  await page.waitForSelector('#android-setup[open]');
  assert.equal(await page.locator('#android-setup .setup-steps > li').count(), 2, 'two steps');
  await page.screenshot({ path: '/tmp/g1.png', fullPage: false });
  const resume = () => page.evaluate(() => window.suisuiAndroidResume());
  // step 1: one button walks through the missing items
  assert.match(await page.textContent('#setup-system-copy'), /还差 3 项/);
  await page.click('#setup-system button');
  await resume(); await page.waitForTimeout(700);
  await resume(); await page.waitForTimeout(700);
  await resume(); await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => window.__native.opened), ['overlay', 'battery', 'fullscreen'], 'opened each missing item once, in order');
  assert.match(await page.textContent('#setup-system-copy'), /还差 1 项/);
  // step 2: opens the permission page, then 自启动, then asks to confirm
  await page.click('#setup-phone button[data-setup]');
  await resume(); await page.waitForTimeout(700);
  await resume(); await page.waitForTimeout(700);
  assert.deepEqual((await page.evaluate(() => window.__native.opened)).slice(3), ['perm', 'auto']);
  assert.equal(await page.textContent('#setup-phone button[data-setup]'), '都设置好了');
  assert.equal(await page.locator('#setup-phone-list li.ok').count(), 1, 'Xiaomi switches read as on');
  await page.click('#setup-phone button[data-setup]');
  assert.equal(await page.evaluate(() => document.getElementById('setup-phone').classList.contains('done')), true);
  // optional card on Xiaomi: manual steps, no pin call
  assert.equal(await page.textContent('#setup-widget button'), '怎么添加');
  await page.click('#setup-widget button');
  assert.equal((await page.evaluate(() => window.__native.opened)).includes('pin'), false);
  await page.screenshot({ path: '/tmp/g2.png' });
  assert.deepEqual(errors, []);
  console.log('v1.29 guide ok');
  await browser.close();
})().catch(async e => { console.error(e); await browser?.close(); process.exit(1); });
