// 1.23 admin 兑换码: generate in groups (每组几个), the 按组导出 table (tick groups → one CSV), and ticking codes for bulk copy/export/停用.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium, launchOptions } = require('./test-environment.cjs');
const PORT = 8790 + Math.floor(Math.random() * 90), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-admin-'));
(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const token = /设置口令是\s+(\S+)/.exec(log)[1];
  const browser = await chromium.launch(launchOptions);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(SERVER + '/admin/');
    const su = await page.evaluate(async t => { const r = await fetch('api/setup', { method: 'POST', credentials: 'same-origin', headers: { 'x-suisui-admin': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: t, password: 'admin groups test' }) }); return r.status; }, token); assert.equal(su, 200);
    await page.goto(SERVER + '/admin/#codes'); await page.reload(); await page.locator('#make-codes').waitFor();
    await page.fill('#make-codes [name=count]', '25'); await page.fill('#make-codes [name=groupSize]', '10'); await page.fill('#make-codes [name=batch]', '小红书');
    await page.click('#make-codes button[type=submit]');
    await page.locator('.made-group').first().waitFor();
    assert.deepEqual(await page.locator('.made-group b').allTextContents(), ['小红书 第 1 组', '小红书 第 2 组', '小红书 第 3 组'], '25 codes, 10 per group → 3 groups');
    await page.locator('#groups tr[data-group]').first().waitFor();
    assert.equal(await page.locator('#groups tr[data-group]').count(), 3, 'the 按组导出 table lists each group');
    // one group's 导出
    let [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#groups tr[data-group="小红书 第 2 组"] a').click()]);
    let rows = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n'); assert.equal(rows.length, 11, 'one group = 10 codes + header');
    assert.equal(await page.locator('#groups tr[data-group="小红书 第 2 组"] a').getAttribute('download'), '兑换码-小红书 第 2 组.csv', 'file named after the group');
    // tick two groups → one CSV
    await page.locator('#groups tr[data-group="小红书 第 1 组"] td.pick input').check();
    await page.locator('#groups tr[data-group="小红书 第 3 组"] td.pick input').check();
    assert.equal(await page.locator('#groups-export').textContent(), '导出所选 2 组');
    [dl] = await Promise.all([page.waitForEvent('download'), page.click('#groups-export')]);
    rows = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n'); assert.equal(rows.length, 16, 'groups 1 + 3 = 15 codes');
    await page.screenshot({ path: path.resolve(__dirname, '../test-results/admin-groups.png'), fullPage: true });
    // 查看 a group, tick all its codes, bulk 停用
    await page.locator('#groups tr[data-group="小红书 第 3 组"] [data-group-act=view]').click();
    await page.waitForFunction(() => document.querySelectorAll('#codes tr[data-row]').length === 5);
    await page.locator('#codes th.pick input').check();
    assert.equal(await page.locator('#bulk-n').textContent(), '已选 5 个', 'header box ticks the whole page');
    [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-bulk=export]')]);
    rows = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n'); assert.equal(rows.length, 6, 'ticked codes export');
    await page.click('[data-bulk=copy]');
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).split('\n').length, 5, 'ticked codes copy');
    await page.locator('#codes tr[data-row] td.pick input').first().uncheck();
    assert.equal(await page.locator('#bulk-n').textContent(), '已选 4 个');
    await page.click('[data-bulk=disable]'); await page.click('#confirm-yes');
    await page.waitForFunction(() => document.querySelectorAll('#codes .pill.bad').length === 4);
    await page.screenshot({ path: path.resolve(__dirname, '../test-results/admin-bulk.png') });
    // 删除 the 4 disabled codes of 第 3 组
    await page.click('[data-bulk=delete]'); await page.click('#confirm-yes');
    await page.waitForFunction(() => document.querySelectorAll('#codes tr[data-row]').length === 1);
    assert.equal(await page.locator('#code-bulk').isHidden(), true, 'deleted codes leave the selection');
    assert.deepEqual(errors, []);
    console.log('PASS: admin 兑换码 — 每组几个 splits a batch into groups, 按组导出 (one group or ticked groups in one CSV), tick codes → 复制 / 导出 / 停用 in bulk');
  } finally { await browser.close(); proc.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
