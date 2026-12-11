// 1.42: on the lock screen only a real swipe up opens the phone; taps on the bottom bar / progress line,
// short or sideways swipes, and swipes inside the to-do list do not.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const day = new Date().toISOString().slice(0, 10);
const rec = JSON.stringify({ schema: 2, rev: 2, day, archive: [], log: [], groups: [{ id: 'work', name: '工作', color: '#2f6fd0', icon: 'briefcase' }],
  tasks: [{ id: 'a', title: '写周报', group: 'work', done: false, completedAt: 0, createdAt: 1, date: '', repeat: 'none', pinned: false }], settings: { palette2: true, firstUse: 1, tipsSeen: true, exitHintShows: 0 } });
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript(raw => { window.__unlock = []; window.SuiSuiAndroid = { load: () => raw, save: j => { raw = j; return true; }, isLockMode: () => true, notificationsAllowed: () => true,
    permissions: () => '{"notifications":true,"overlay":true}', unlock: o => window.__unlock.push(o), version: () => '1.42.0', autoBackup: () => true }; }, rec);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url + '/?mode=lock', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  const cdp = await c.newCDPSession(p);
  const swipe = async (x, y, dx, dy, ms = 200) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 6, y: y + dy * i / 6 }] }); await p.waitForTimeout(ms / 6); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(120);
  };
  const unlocks = () => p.evaluate(() => window.__unlock.length);
  assert.equal(await p.textContent('#lock-exit'), '上滑进入手机');
  await p.locator('#lock-exit').tap(); await p.waitForTimeout(150);
  assert.equal(await unlocks(), 0, 'tap on the bottom bar does not open the phone');
  await p.locator('#see-all').tap({ force: true }); await p.waitForTimeout(150);
  assert.equal(await unlocks(), 0, 'tap on 全部完成 line does not open the phone');
  assert.ok(!(await p.locator('#see-all').innerText()).includes('全部清单'), '全部清单 link hidden on the lock screen');
  await swipe(195, 780, 0, -70); assert.equal(await unlocks(), 0, 'short swipe: no');
  await swipe(60, 780, 240, -150); assert.equal(await unlocks(), 0, 'sideways swipe: no');
  await swipe(195, 780, 0, -200, 1600); assert.equal(await unlocks(), 0, 'very slow drag: no');
  const list = await p.locator('#activity-list').boundingBox();
  await swipe(195, list.y + list.height / 2, 0, -200); assert.equal(await unlocks(), 0, 'swipe inside the to-do card: no');
  await swipe(195, 790, 0, -220); assert.deepEqual(await p.evaluate(() => window.__unlock), [false], 'real swipe up opens the phone');
  const bar = await p.locator('#lock-exit').boundingBox(); assert.ok(844 - (bar.y + bar.height) >= 48, '1.43: the bar sits above the system gesture strip'); await p.screenshot({ path: '/tmp/lock-bar.png' });
  assert.deepEqual(errs, []); console.log('PASS: lock screen opens only on a real swipe up'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
