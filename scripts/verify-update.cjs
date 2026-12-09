// 1.40: 更新提醒 — only a version published in the admin prompts; 「以后再说」 waits for a higher one; Android updates in the App.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, demo: false });
  await c.addInitScript(() => {
    const st = { raw: sessionStorage.getItem('n') || '', dl: [] }; window.__n = st;
    const pub = () => JSON.parse(sessionStorage.getItem('pub') || 'null');
    window.__suisuiTestUpdateConfig = async () => ({ update: pub() });
    window.SuiSuiAndroid = { load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('n', j); return true; }, version: () => '1.39.0',
      downloadUpdate: u => { st.dl.push(u); [10, 60, 101].forEach((p, i) => setTimeout(() => window.suisuiUpdateProgress(p), 150 * (i + 1))); },
      notificationsAllowed: () => true, isLockMode: () => false, permissions: () => '{}', autoBackup: () => true };
  });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const open = async () => { await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(700); await p.evaluate(() => document.querySelectorAll('dialog[open]:not(#update-dialog)').forEach(d => d.close())); await p.waitForTimeout(4200); return p.evaluate(() => document.getElementById('update-dialog').open); };
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => { localStorage.setItem('suisui-update', '{}'); sessionStorage.removeItem('pub'); });
  assert.equal(await open(), false, 'nothing published → no prompt');
  await p.evaluate(() => sessionStorage.setItem('pub', JSON.stringify({ version: '1.39', notes: '', force: false, apk: 'https://app.suisuiqingdan.com/suisui.apk' })));
  assert.equal(await open(), false, 'same version as installed → no prompt');
  await p.evaluate(() => sessionStorage.setItem('pub', JSON.stringify({ version: '1.40', notes: '1. 待办丢了可以一键找回\n2. 计时按钮看得清', force: false, apk: 'https://app.suisuiqingdan.com/suisui.apk' })));
  assert.equal(await open(), true, 'published newer → prompt');
  assert.equal(await p.textContent('#update-title'), '有新版本 1.40');
  assert.deepEqual(await p.$$eval('#update-notes li', l => l.map(x => x.textContent)), ['待办丢了可以一键找回', '计时按钮看得清']);
  await p.screenshot({ path: '/tmp/update-dialog.png' });
  await p.click('#update-now'); await p.waitForTimeout(250);
  assert.match(await p.textContent('#update-status'), /正在下载新版本 \d+%/);
  await p.waitForTimeout(500);
  assert.deepEqual(await p.evaluate(() => window.__n.dl), ['https://app.suisuiqingdan.com/suisui.apk']);
  assert.match(await p.textContent('#update-status'), /安装界面已经打开/);
  await p.screenshot({ path: '/tmp/update-installing.png' });
  // closed without choosing: not again the same day
  await p.evaluate(() => document.getElementById('update-dialog').close());
  assert.equal(await open(), false, 'shown today → not again on the next opening');
  // 「以后再说」: hidden until a higher version
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('suisui-update')); s.shownAt = 0; localStorage.setItem('suisui-update', JSON.stringify(s)); });
  assert.equal(await open(), true, 'next day → asks again');
  await p.click('#update-later');
  assert.equal(await open(), false, '以后再说 → quiet');
  assert.match(await p.textContent('#sum-about'), /有新版本 1\.40/, '关于 shows it');
  await p.evaluate(() => sessionStorage.setItem('pub', JSON.stringify({ version: '1.41', notes: '', force: true, apk: 'https://app.suisuiqingdan.com/suisui.apk' })));
  assert.equal(await open(), true, 'higher version → asks again');
  assert.ok(await p.evaluate(() => document.getElementById('update-later').hidden), 'force: no 以后再说');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  assert.ok(await p.evaluate(() => document.getElementById('update-dialog').open), 'force: cannot be dismissed');
  assert.deepEqual(errs, []); console.log('update ok'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
