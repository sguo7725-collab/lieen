// 1.39: the app opens with an empty list while the phone still has automatic backups → it asks to restore, one tap.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const backup = (titles, at) => ({ name: '碎碎清单-备份-周二.json', at, text: JSON.stringify({ app: 'suisui', version: 2, tasks: titles.map((t, i) => ({ id: 'b' + i + at, title: t, group: 'work', done: false, createdAt: at })), archive: [], groups: [], log: [] }) });
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, demo: false });
  await c.addInitScript(list => { const st = { raw: sessionStorage.getItem('n') || '' }; window.__n = st;
    window.SuiSuiAndroid = { load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('n', j); return true; }, autoBackup: () => true, listBackups: () => JSON.stringify(list),
      notificationsAllowed: () => true, isLockMode: () => false, permissions: () => '{}', version: () => 't' }; },
    [backup(['旧的一件'], Date.UTC(2026, 11, 1)), backup(['交房租', '买猫粮', '写周报'], Date.UTC(2026, 11, 8)), { name: 'x.json', at: 5, text: 'not json' }]);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelectorAll('dialog[open]:not(#restore-dialog)').forEach(d => d.close()));
  await p.waitForTimeout(2000);
  assert.ok(await p.evaluate(() => document.getElementById('restore-dialog').open), 'empty list → restore dialog');
  const rows = await p.$$eval('.restore-row', r => r.map(x => x.textContent));
  assert.equal(rows.length, 2, 'broken file skipped'); assert.match(rows[0], /12月\d+日.*3 件待办/, 'newest first');
  await p.screenshot({ path: '/tmp/restore-dialog.png' });
  await p.click('.restore-row'); await p.waitForTimeout(400);
  assert.ok(await p.evaluate(() => document.getElementById('import-dialog').open), 'goes to merge/replace');
  await p.click('#import-merge'); await p.waitForTimeout(400);
  const titles = await p.evaluate(() => JSON.parse(window.__n.raw).tasks.map(t => t.title));
  assert.deepEqual(titles.sort(), ['交房租', '写周报', '买猫粮'].sort(), 'restored and saved');
  // a list with to-dos: no prompt
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2800);
  assert.ok(!(await p.evaluate(() => document.getElementById('restore-dialog').open)), 'no prompt when list has to-dos');
  // settings button is shown on Android
  assert.ok(!(await p.evaluate(() => document.getElementById('restore-auto-button').hidden)));
  await p.screenshot({ path: '/tmp/restore.png' });
  assert.deepEqual(errs, []); console.log('restore ok'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
