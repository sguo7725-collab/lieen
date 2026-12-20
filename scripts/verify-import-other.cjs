// 1.49 从其他 App 导入：滴答清单 CSV、一行一件的文本
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
  const csv = path.join(dir, 'TickTick-backup.csv'), txt = path.join(dir, 'list.txt');
  fs.writeFileSync(csv, '\uFEFF"Date: 2026-12-20+0000"\n"Version: 7.1"\n"Status: \n0 Normal\n1 Completed\n2 Archived"\n"Folder Name","List Name","Title","Kind","Tags","Content","Is Check list","Start Date","Due Date","Reminder","Repeat","Priority","Status","Created Time","Completed Time","Order","Timezone","Is All Day","Is Floating","Column Name","Column Order","View Mode","taskId","parentId"\n'
    + '"","购物","买牛奶","TEXT","","全脂的, 要大瓶","N","","2026-12-21T07:30:00+0000","","","0","0","","","1","Asia/Shanghai","false","false","","","list","11",""\n'
    + '"","购物","买鸡蛋","TEXT","","","N","","","","","0","0","","","2","Asia/Shanghai","","false","","","list","12","11"\n'
    + '"","周会","周报","TEXT","","","N","","2026-12-21T16:00:00+0000","","RRULE:FREQ=WEEKLY;INTERVAL=1","0","0","","","3","Asia/Shanghai","true","false","","","list","13",""\n'
    + '"","周会","已经做完的","TEXT","","","N","","","","","0","2","","","4","Asia/Shanghai","","false","","","list","14",""\n');
  fs.writeFileSync(txt, '- 交水电费\n2. 预约体检\n[x] 已完成的\n[ ] 给猫买粮\n\n回邮件\n');
  const b = await chromium.launch(launchOptions);
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Shanghai' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
  const before = await p.evaluate(() => window.suisui.pro.state.tasks.length);
  await p.setInputFiles('#import-file', csv);
  await p.waitForSelector('#import-dialog[open]');
  assert.match(await p.textContent('#import-summary'), /从滴答清单读到 2 件.*已完成的 1 件不导入/);
  await p.click('#import-merge');
  const r = await p.evaluate(() => { const s = window.suisui.pro.state; const by = n => s.tasks.find(t => t.title === n); const gname = id => s.groups.find(g => g.id === id)?.name;
    return { n: s.tasks.length, milk: by('买牛奶'), egg: by('买鸡蛋'), report: by('周报'), g1: gname(by('买牛奶')?.group), g2: gname(by('周报')?.group), done: !!by('已经做完的') }; });
  assert.equal(r.n, before + 2, 'two top-level tasks, the egg becomes a subtask');
  assert.equal(r.milk.date, '2026-12-21'); assert.equal(r.milk.time, '15:30'); assert.equal(r.milk.note, '全脂的, 要大瓶');
  assert.deepEqual(r.milk.subtasks.map(s => s.title), ['买鸡蛋']); assert.equal(r.egg, undefined);
  assert.equal(r.report.repeat, 'weekly'); assert.equal(r.report.time, '');
  assert.equal(r.g1, '购物'); assert.equal(r.g2, '周会'); assert.equal(r.done, false);
  await p.waitForTimeout(400); await p.setInputFiles('#import-file', txt);
  await p.waitForSelector('#import-dialog[open]');
  assert.match(await p.textContent('#import-summary'), /从文本读到 4 件.*已完成的 1 件/);
  await p.click('#import-merge');
  const titles = await p.evaluate(() => window.suisui.pro.state.tasks.map(t => t.title));
  for (const t of ['交水电费', '预约体检', '给猫买粮', '回邮件']) assert.ok(titles.includes(t), t);
  assert.ok(!titles.includes('已完成的'));
  assert.deepEqual(errs, []);
  await b.close(); console.log('import-other ok');
})().catch(e => { console.error(e); process.exit(1); });
