// 1.41: the lock screen shows only unfinished to-dos. Ticking one off there makes it leave the lock screen;
// the App still lists it under 已完成, and the card count keeps the day's progress (done/total).
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const day = new Date().toISOString().slice(0, 10);
const task = (id, title, group, done) => ({ id, title, group, done, completedAt: done ? Date.now() - 6e4 : 0, createdAt: 1, date: '', repeat: 'none', pinned: false });
const rec = JSON.stringify({ schema: 2, rev: 3, day, archive: [], log: [], groups: [{ id: 'work', name: '工作', color: '#2f6fd0', icon: 'briefcase' }, { id: 'life', name: '生活', color: '#2f9e6a', icon: 'house' }],
  tasks: [task('a', '写周报', 'work', false), task('b', '交房租', 'life', false), task('c', '买猫粮', 'life', true), task('d', '回邮件', 'work', false)],
  settings: { palette2: true, firstUse: 1, tipsSeen: true, motion: false } });
(async () => {
  const b = await chromium.launch(launchOptions);
  const ctx = async lock => {
    const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await c.addInitScript(([raw, lock]) => { const st = { raw: sessionStorage.getItem('n') || raw }; window.__n = st;
      window.SuiSuiAndroid = { load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('n', j); return true; }, isLockMode: () => lock, notificationsAllowed: () => true,
        permissions: () => '{"notifications":true,"overlay":true}', unlock: () => {}, version: () => '1.41.0', autoBackup: () => true }; }, [rec, lock]);
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.errs = errs;
    await p.goto(url + (lock ? '/?mode=lock' : '/'), { waitUntil: 'networkidle' }); await p.waitForTimeout(500); return p;
  };
  const lock = await ctx(true);
  const ids = () => lock.locator('#activity-list .lock-task').evaluateAll(e => e.map(x => x.dataset.id));
  assert.deepEqual((await ids()).sort(), ['a', 'b', 'd'], 'already-finished 买猫粮 is not on the lock screen');
  assert.equal(await lock.locator('[data-lock-group=life] .lock-group-count').textContent(), '1/2', 'card count keeps the day progress');
  await lock.locator('.lock-task[data-id=b]').click(); await lock.waitForTimeout(1500);
  assert.deepEqual((await ids()).sort(), ['a', 'd'], 'ticked off on the lock screen → gone from it');
  assert.equal(await lock.locator('[data-lock-group=life]').count(), 0, 'a group with nothing left has no card');
  assert.ok(JSON.parse(await lock.evaluate(() => window.__n.raw)).tasks.find(t => t.id === 'b').done, 'saved as done');
  for (const id of ['a', 'd']) { await lock.locator(`.lock-task[data-id=${id}]`).click(); await lock.waitForTimeout(1500); }
  assert.match(await lock.locator('#activity-list').textContent(), /今天的事都完成了/, 'all done → a finished message, not an empty-day one');
  await lock.screenshot({ path: '/tmp/lock-open.png' });
  // the App keeps its usual view: finished items under 已完成
  const app = await ctx(false);
  await app.evaluate(raw => { window.__n.raw = raw; }, await lock.evaluate(() => window.__n.raw)); await app.reload({ waitUntil: 'networkidle' }); await app.waitForTimeout(400);
  await app.evaluate(raw => { sessionStorage.setItem('n', raw); }, await lock.evaluate(() => window.__n.raw)); await app.reload({ waitUntil: 'networkidle' }); await app.waitForTimeout(400);
  assert.equal(await app.locator('.done-row').count(), 4, 'App still shows all four under 已完成');
  assert.equal(await app.locator('#activity-list .lock-task.is-done').count(), 4, 'App preview card keeps finished rows');
  assert.deepEqual([...lock.errs, ...app.errs], []); console.log('PASS: lock screen shows only unfinished to-dos; App unchanged'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
