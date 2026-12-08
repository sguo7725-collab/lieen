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
  assert.equal(await page.locator('#setup-required, #setup-optional').count(), 2, 'two groups: 必开 / 选开');
  for (const id of ['req-notify', 'req-overlay', 'req-battery', 'req-fullscreen', 'req-brand']) assert.ok((await page.locator(`#${id} p`).textContent()).length > 10, `${id} explains itself`);
  await page.screenshot({ path: '/tmp/g1.png' });
  const resume = () => page.evaluate(() => window.suisuiAndroidResume());
  assert.match(await page.textContent('#setup-required-copy'), /还差 4 项/);
  // 一键依次开启: overlay, battery, fullscreen, then the maker's page
  await page.click('[data-setup=walk]');
  for (let i = 0; i < 4; i++) { await resume(); await page.waitForTimeout(700); }
  assert.deepEqual(await page.evaluate(() => window.__native.opened), ['overlay', 'battery', 'fullscreen', 'perm'], 'opened each missing item once, in order');
  assert.equal(await page.locator('#req-brand').evaluate(li => li.classList.contains('done')), true, 'Xiaomi switches read as on');
  assert.match(await page.textContent('#setup-required-copy'), /还差 1 项/, 'battery was declined');
  // single item button
  await page.click('#req-battery button');
  assert.equal((await page.evaluate(() => window.__native.opened)).at(-1), 'battery');
  // 选开: 自启动 opens its page then asks to confirm; 锁定后台 confirms by hand
  await page.click('#opt-autostart button'); await page.waitForTimeout(900);
  assert.equal(await page.textContent('#opt-autostart button'), '我已打开');
  await page.click('#opt-autostart button');
  assert.equal(await page.locator('#opt-autostart').evaluate(li => li.classList.contains('done')), true);
  assert.match(await page.textContent('#opt-recents-copy'), /最近任务/);
  await page.click('#opt-recents button');
  assert.equal(await page.locator('#opt-recents').evaluate(li => li.classList.contains('done')), true);
  // optional card on Xiaomi: manual steps, no pin call
  assert.equal(await page.textContent('#setup-widget button'), '添加到桌面', 'one button that adds the card');
  await page.click('#setup-widget button');
  assert.equal((await page.evaluate(() => window.__native.opened)).includes('pin'), true, 'asks the launcher to add it');
  await page.waitForTimeout(4300);
  assert.match(await page.textContent('#setup-widget-copy'), /长按/, 'no dialog appeared: says how to add it by hand');
  // a step ticked by hand can be unticked
  await page.click('#opt-recents button');
  assert.equal(await page.locator('#opt-recents').evaluate(li => li.classList.contains('done')), false, '锁定后台 unticked');
  assert.equal(await page.textContent('#opt-recents button'), '我已锁定');
  await page.click('#opt-autostart button');
  assert.equal(await page.locator('#opt-autostart').evaluate(li => li.classList.contains('done')), false, '自启动 unticked');
  await page.screenshot({ path: '/tmp/g2.png' });
  // home group tabs: long-press drag to reorder
  await page.evaluate(() => document.getElementById('android-setup').close());
  const ids = await page.$$eval('#filter-tabs button[data-filter]', bs => bs.map(b => b.dataset.filter));
  const g = ids.filter(i => i !== 'all' && i !== 'repeat');
  const a = await page.locator(`#filter-tabs [data-filter="${g[0]}"]`).boundingBox(), b = await page.locator(`#filter-tabs [data-filter="${g[1]}"]`).boundingBox();
  const x = a.x + a.width / 2, y = a.y + a.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(500);
  for (let i = 1; i <= 10; i++) { await page.mouse.move(x + (b.x + b.width - x + 6) * i / 10, y); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(450);
  const after = await page.$$eval('#filter-tabs button[data-filter]', bs => bs.map(b => b.dataset.filter).filter(i => i !== 'all' && i !== 'repeat'));
  assert.deepEqual(after.slice(0, 2), [g[1], g[0]], 'tabs swapped');
  assert.deepEqual(JSON.parse(await page.evaluate(() => window.__native.raw)).groups.map(x => x.id).slice(0, 2), [g[1], g[0]], 'order saved');
  await page.locator(`#filter-tabs [data-filter="${g[1]}"]`).click();
  assert.equal(await page.locator(`#filter-tabs [data-filter="${g[1]}"]`).evaluate(e => e.classList.contains('active')), true, 'tap still filters');
  assert.deepEqual(errors, []);
  console.log('v1.29 guide + tab drag ok');
  await browser.close();
})().catch(async e => { console.error(e); await browser?.close(); process.exit(1); });
