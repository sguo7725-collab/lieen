// 1.37: the list is copied to 「下载/碎碎清单」 when the app goes to the background; a fresh install offers to restore it.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, demo: false });
  await c.addInitScript(() => { const st = { raw: sessionStorage.getItem('n') || '', backups: [] }; window.__n = st;
    window.SuiSuiAndroid = { load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('n', j); return true; }, autoBackup: j => { st.backups.push(j); return true; }, notificationsAllowed: () => true, isLockMode: () => false, permissions: () => '{}', version: () => 't' }; });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  assert.match(await p.textContent('#toast-message'), /自动备份恢复/, 'fresh install offers the backup');
  assert.equal(await p.textContent('#undo-button'), '导入备份');
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await p.evaluate(() => { document.getElementById('task-input').value = '背单词'; document.getElementById('add-form').requestSubmit(); });
  await p.waitForTimeout(300);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const n = await p.evaluate(() => window.__n.backups.length); assert.equal(n, 1, 'backup written when leaving the app');
  assert.ok(JSON.parse(await p.evaluate(() => window.__n.backups[0])).tasks.some(t => t.title === '背单词'), 'backup holds the list');
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await p.evaluate(() => window.__n.backups.length), 1, 'unchanged list is not written again');
  // a returning user (saved data) gets no prompt
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  assert.doesNotMatch((await p.textContent('#toast-message')) || '', /自动备份恢复/);
  assert.deepEqual(errs, []); console.log('auto backup ok'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
