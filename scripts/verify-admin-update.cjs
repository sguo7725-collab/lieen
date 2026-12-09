// 1.40 admin 「App 更新提醒」: fill in → 发布 (confirm) → the App's /api/config carries it; 撤回 clears it.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium, launchOptions } = require('./test-environment.cjs');
const PORT = 8700 + Math.floor(Math.random() * 80), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-admin-upd-'));
(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const token = /设置口令是\s+(\S+)/.exec(log)[1];
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(SERVER + '/admin/');
    await page.evaluate(async t => fetch('api/setup', { method: 'POST', credentials: 'same-origin', headers: { 'x-suisui-admin': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: t, password: 'admin update test' }) }), token);
    await page.goto(SERVER + '/admin/#settings'); await page.reload(); await page.locator('#update-form').waitFor();
    await page.waitForTimeout(500);
    assert.equal(await page.textContent('#update-state'), '现在没有提醒');
    await page.fill('#update-form [name=updVersion]', '1.40');
    await page.fill('#update-form [name=updNotes]', '1. 待办丢了可以一键找回\n2. 计时按钮看得清');
    await page.click('#update-form button[type=submit]');
    await page.getByRole('button', { name: '发布', exact: true }).click();
    await page.waitForTimeout(600);
    assert.match(await page.textContent('#update-state'), /现在提醒的是 1\.40/);
    const cfg = await (await fetch(SERVER + '/api/config')).json();
    assert.equal(cfg.update.version, '1.40'); assert.match(cfg.update.notes, /一键找回\n2\./);
    await page.locator('#update-form').screenshot({ path: '/tmp/admin-update.png' });
    await page.click('#update-withdraw'); await page.getByRole('button', { name: '撤回', exact: true }).click(); await page.waitForTimeout(600);
    assert.equal((await (await fetch(SERVER + '/api/config')).json()).update, null);
    assert.deepEqual(errors, []); console.log('PASS: admin App 更新提醒 publish / withdraw');
  } catch (e) { console.error(log.slice(-800)); throw e; } finally { await browser.close(); proc.kill(); fs.rmSync(data, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
