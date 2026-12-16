// 1.47 日历 + 提前显示: tap a day, add a to-do for it; it appears on its day, or `lead` days early (with 「还有 N 天」);
// past days take no new to-dos; the add sheet and the edit sheet offer the same choice; the lock screen follows.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const dk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return dk(d); };
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { window.SUISUI_DEMO = false; });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const st = () => p.evaluate(() => JSON.parse(JSON.stringify(window.suisui.pro.state)));
  await p.click('#open-calendar'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.body.dataset.view), 'calendar');
  assert.equal(await p.locator('.cal-cell.selected.today').count(), 1, 'opens on today');
  // a day in 10 days, shown 3 days early
  const far = plus(6), near = plus(2);
  const go = async key => { while (!(await p.locator(`[data-cal-day="${key}"]:not(.out)`).count())) { await p.click('[data-cal-shift="1"]'); await p.waitForTimeout(100); } await p.click(`[data-cal-day="${key}"]:not(.out)`); };
  // 加一件 opens the full add sheet on that day (all options), and closing it comes back to the calendar
  const addOn = async (key, lead, title) => {
    await go(key); await p.click('#cal-add-open'); await p.waitForTimeout(250);
    assert.equal(await p.evaluate(() => document.body.classList.contains('adding')), true, 'full add sheet opens');
    assert.equal(await p.locator('#add-lead-row').isVisible(), true, 'with 提前显示 for a later day');
    await p.click(`[data-add-lead="${lead}"]`); await p.fill('#task-input', title);
    await p.locator('#add-form').evaluate(f => f.requestSubmit()); await p.waitForTimeout(250);
    await p.click('#add-backdrop'); await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => document.body.dataset.view), 'calendar', 'back on the calendar after closing');
  };
  await addOn(far, 3, '交房租');
  let t = (await st()).tasks.find(x => x.title === '交房租');
  assert.equal(t.date, far); assert.equal(t.lead, 3);
  assert.match(await p.textContent('#cal-day-list'), /交房租[\s\S]*提前3天出现在清单里/);
  assert.equal(await p.locator(`[data-cal-day="${far}"] .cal-dots i`).count(), 1, 'dot on that day');
  await addOn(near, 3, '买生日礼物');
  assert.match(await p.textContent('#cal-day-title'), /\d+月\d+日/);
  await p.screenshot({ path: '/tmp/cal-glass.png' });
  // past day: no adding
  await p.click('[data-cal-shift="-1"]'); await p.click('[data-cal-shift="-1"]'); await p.click('.cal-cell:not(.out) >> nth=3');
  assert.equal(await p.locator('#cal-add-open').isHidden(), true, 'past days take no new to-dos');
  await p.click('#cal-today'); assert.match(await p.textContent('#cal-day-title'), /^今天 · \d+月\d+日 周./, 'today title is not 今天 · 今天');
  assert.equal(await p.locator('#preview-panel').isVisible(), false, 'no lock preview under the calendar on phones');
  // back to the list: the near one is already there with 还有 2 天, the far one is not
  await p.click('#calendar-back'); await p.waitForTimeout(300);
  const rows = await p.locator('#task-list').innerText();
  assert.match(rows, /买生日礼物[\s\S]*还有 2 天/); assert.doesNotMatch(rows, /交房租/);
  // edit sheet: change the far one to 提前1周 → shows now
  t = (await st()).tasks.find(x => x.title === '交房租');
  await p.click('#open-calendar'); await go(t.date); await p.click(`[data-cal-task="${t.id}"]`);
  await p.waitForTimeout(300);
  if (await p.locator('[data-edit-panel=when]').count()) await p.click('[data-edit-panel=when]');
  assert.equal(await p.locator('#edit-lead-row').isVisible(), true, 'edit sheet offers 提前显示 for a later date');
  await p.click('[data-edit-lead="7"]'); await p.evaluate(() => document.getElementById('edit-form').requestSubmit()); await p.waitForTimeout(300); await p.click('#calendar-back'); await p.waitForTimeout(300);
  assert.equal((await st()).tasks.find(x => x.title === '交房租').lead, 7);
  assert.match(await p.locator('#task-list').innerText(), /交房租[\s\S]*还有 6 天/);
  // add sheet: 明天 + 提前1天
  await p.locator('#fab-add').click(); await p.waitForTimeout(200);
  await p.locator('[data-add-when=tomorrow]').click();
  assert.equal(await p.locator('#add-lead-row').isVisible(), true, 'add sheet offers 提前显示 for 明天');
  await p.click('[data-add-lead="1"]'); await p.fill('#task-input', '取快递'); await p.locator('#add-form').evaluate(f => f.requestSubmit()); await p.waitForTimeout(300);
  t = (await st()).tasks.find(x => x.title === '取快递');
  assert.equal(t.date, plus(1)); assert.equal(t.lead, 1);
  // the lock screen follows the same rule
  const raw = await p.evaluate(() => JSON.stringify(window.suisui.pro.state));
  const lc = await b.newContext({ demo: false, viewport: { width: 390, height: 844 } });
  await lc.addInitScript(r => { window.SuiSuiAndroid = { load: () => r, save: () => true, isLockMode: () => true, notificationsAllowed: () => true, permissions: () => '{}', unlock: () => {}, version: () => '1.47.0' }; }, raw);
  const lp = await lc.newPage(); await lp.goto(url + '/?mode=lock', { waitUntil: 'networkidle' }); await lp.waitForTimeout(400);
  const lock = await lp.locator('#activity-list').innerText();
  assert.match(lock, /买生日礼物/); assert.match(lock, /交房租/); assert.match(lock, /取快递/);
  // night theme look
  assert.deepEqual(errs, []); console.log('PASS: calendar, 提前显示 in calendar / add / edit, lock screen'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
