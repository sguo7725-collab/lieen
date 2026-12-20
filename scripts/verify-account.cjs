// 1.48 账号与同步（App 端，两台「设备」= 两个浏览器环境，连一个本地后台）：
// 验证码注册 + 设密码、本机待办合并上传、另一台用密码登录拿到同样的待办、加 / 完成 / 删除互相同步、
// 第三台登录把最久没用的挤下线（提示、本机数据还在）、退出登录、密码错误提示、忘记密码。
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const PORT = 9100 + Math.floor(Math.random() * 100), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-acct-app-'));

(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1', SMS_DEV: '1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const { kty, crv, x, y } = crypto.createPublicKey(crypto.createPrivateKey(fs.readFileSync(path.join(data, 'license-key.pem')))).export({ format: 'jwk' });
  const cfg = { server: SERVER, publicKey: { kty, crv, x, y } };
  const b = await chromium.launch(launchOptions);
  const errs = [];
  const device = async (name, demo) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, demo });
    await c.addInitScript(conf => { window.SUISUI_PRO_CONFIG = conf; }, cfg);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    return p;
  };
  const titles = p => p.evaluate(() => window.suisui.pro.state.tasks.map(t => t.title).sort());
  const openAccount = async p => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    if (!['tasks', 'settings'].includes(await p.evaluate(() => document.body.dataset.view))) { await p.evaluate(() => document.querySelector('.nav-button[data-view=tasks]').click()); await p.waitForTimeout(300); }
    if (await p.evaluate(() => document.body.dataset.view) !== 'settings') await p.locator('.nav-button[data-view=settings]').click();
    if (await p.evaluate(() => document.body.dataset.settingsPage) !== 'account') {
      if (await p.evaluate(() => document.body.dataset.settingsPage) !== 'index') await p.locator('#settings-back').click();
      await p.locator('#account-row').click();
    }
    await p.waitForTimeout(300);
  };
  const add = async (p, title) => {
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    if (await p.evaluate(() => document.body.dataset.view) !== 'tasks') await p.locator('.nav-button[data-view=tasks]').click();
    await p.click('#fab-add'); await p.fill('#task-input', title); await p.locator('#add-form').evaluate(f => f.requestSubmit()); await p.waitForTimeout(200);
    await p.locator('#add-backdrop').click({ force: true }).catch(() => {}); await p.waitForTimeout(200);
  };
  const sync = p => p.evaluate(() => window.SuiSuiAccount.syncNow('test'));
  const syncTwice = async p => { await sync(p); await p.waitForTimeout(700); await sync(p); await p.waitForTimeout(300); };
  try {
    // ---- A: a phone with the six sample to-dos; the entry is top-left on the home page
    const A = await device('A', true);
    assert.ok(await A.locator('#account-entry').isVisible(), 'account entry on the home page');
    await A.click('#account-entry'); await A.waitForTimeout(500);
    assert.equal(await A.evaluate(() => document.body.dataset.settingsPage), 'account', 'it opens the 账号 page');
    assert.equal(await A.textContent('#sum-account'), '未登录');
    await A.screenshot({ path: '/tmp/acct-1-login.png' });
    // password login with a number that has no account → sent to 注册, number kept
    await A.fill('#acct-phone', '138 0013 8000'); await A.fill('#acct-pw', 'abc123'); await A.click('#acct-submit'); await A.waitForTimeout(400);
    assert.equal(await A.getAttribute('[data-acct-tab=reg]', 'aria-selected'), 'true', 'unknown number → 注册');
    assert.match(await A.textContent('#acct-error'), /还没注册/); assert.equal(await A.inputValue('#acct-phone'), '138 0013 8000');
    await A.fill('#acct-phone', ''); await A.click('#acct-send'); assert.match(await A.textContent('#acct-error'), /11 位手机号/, 'needs a phone number');
    await A.fill('#acct-phone', '138 0013 8000'); await A.click('#acct-send'); await A.waitForTimeout(400);
    assert.match(await A.textContent('#acct-send'), /秒后重发/);
    const codeA = await A.evaluate(() => window.__suisuiDevCode); assert.match(codeA, /^\d{6}$/);
    await A.fill('#acct-code', '000001' === codeA ? '000002' : '000001'); await A.fill('#acct-pw', 'abc123'); await A.click('#acct-submit'); await A.waitForTimeout(400);
    assert.match(await A.textContent('#acct-error'), /验证码不对/);
    await A.screenshot({ path: '/tmp/acct-2-setpw.png' });
    await A.fill('#acct-code', codeA); await A.fill('#acct-pw', '12345'); await A.click('#acct-submit'); assert.match(await A.textContent('#acct-error'), /至少 6 位/);
    await A.fill('#acct-pw', 'abc123'); await A.click('#acct-submit'); await A.waitForTimeout(1500);
    assert.ok(await A.locator('#acct-in').isVisible(), 'signed in'); assert.equal(await A.textContent('#acct-name'), '138****8000');
    assert.equal(await A.getAttribute('#account-dot', 'hidden'), null, 'green dot on the home entry');
    await syncTwice(A);
    const aTitles = await titles(A); assert.equal(aTitles.length, 6);
    await A.evaluate(() => window.suisui.pro.renderSettingsSummary?.());
    await A.waitForTimeout(300);
    assert.match(await A.textContent('#acct-sync-state'), /已同步/);
    assert.equal((await A.locator('.acct-device').count()), 1);
    await A.screenshot({ path: '/tmp/acct-3-in.png' });
    // 我的: no lock preview, one button (back to the home page), an avatar from the album that follows the account
    assert.ok(await A.locator('#settings-panel .settings-preview').isHidden(), 'no lock preview on 我的');
    assert.ok(await A.locator('.settings-top .nav-button[data-view=tasks]').isHidden(), 'no ✓ on 我的');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
    await A.setInputFiles('#acct-avatar-file', { name: 'me.png', mimeType: 'image/png', buffer: png }); await A.waitForTimeout(600);
    assert.match(await A.getAttribute('#acct-avatar-img', 'src'), /^data:image\/jpeg;base64,/, 'avatar set'); assert.equal(await A.getAttribute('#account-entry-img', 'hidden'), null, 'home entry shows it');
    await syncTwice(A);

    // ---- B: an empty phone signs in with the password → gets A's six
    const B = await device('B', false);
    await openAccount(B);
    assert.ok(await B.locator('[data-for=code]').isHidden(), '登录 shows the password field first');
    await B.fill('#acct-phone', '13800138000'); await B.fill('#acct-pw', 'wrong1'); await B.click('#acct-submit'); await B.waitForTimeout(400);
    assert.match(await B.textContent('#acct-error'), /密码不对/);
    await B.fill('#acct-pw', 'abc123'); await B.click('#acct-submit'); await B.waitForTimeout(1500);
    await syncTwice(B);
    assert.deepEqual(await titles(B), aTitles, 'B has the account\'s to-dos');
    assert.deepEqual(await B.evaluate(() => window.suisui.pro.state.tasks.map(t => t.id)), await A.evaluate(() => window.suisui.pro.state.tasks.map(t => t.id)), 'same order');

    assert.match(await B.evaluate(() => localStorage.getItem('suisui-avatar') || ''), /^data:image\/jpeg/, 'the avatar follows the account to B');
    // 回顾 lives in 我的; its back button goes home
    await openAccount(B); await B.click('#acct-review'); await B.waitForTimeout(500);
    assert.equal(await B.evaluate(() => document.body.dataset.view), 'review', '回顾 from 我的');
    await openAccount(B); await B.click('#settings-back'); await B.waitForTimeout(300);
    assert.equal(await B.evaluate(() => document.body.dataset.view), 'tasks', 'back on 我的 = home');
    // ---- edits go both ways
    await add(B, '从 B 加的'); await syncTwice(B); await syncTwice(A);
    assert.ok((await titles(A)).includes('从 B 加的'), 'B → A');
    const first = await A.evaluate(() => window.suisui.pro.state.tasks.find(t => !t.done).id);
    await A.evaluate(id => { const s = window.suisui.pro; const t = s.state.tasks.find(x => x.id === id); t.done = true; t.completedAt = Date.now(); s.save(); s.render(); }, first);
    const gone = await A.evaluate(() => { const s = window.suisui.pro; const t = s.state.tasks.find(x => x.title === '从 B 加的'); s.state.tasks = s.state.tasks.filter(x => x !== t); s.save(); s.render(); return t.id; });
    await syncTwice(A); await syncTwice(B);
    assert.equal(await B.evaluate(id => window.suisui.pro.state.tasks.find(t => t.id === id).done, first), true, 'done on A → done on B');
    assert.ok(!(await titles(B)).includes('从 B 加的'), 'deleted on A → gone on B');
    // settings travel too
    await A.evaluate(() => { const s = window.suisui.pro; s.state.settings.uiStyle = 'night'; s.save(); s.applySettings(); });
    await syncTwice(A); await syncTwice(B);
    assert.equal(await B.evaluate(() => window.suisui.pro.state.settings.uiStyle), 'night', 'appearance follows the account');
    // the save after a sync does not echo back and forth
    const revBefore = await B.evaluate(() => JSON.parse(localStorage.getItem('suisui-account')).rev);
    await syncTwice(A); await syncTwice(B);
    assert.equal(await B.evaluate(() => JSON.parse(localStorage.getItem('suisui-account')).rev), revBefore, 'no ping-pong when nothing changed');

    // ---- C signs in: the device unused the longest (A, B synced last) is pushed out
    await syncTwice(B);
    const C = await device('C', false);
    await openAccount(C); await C.fill('#acct-phone', '13800138000'); await C.fill('#acct-pw', 'abc123'); await C.click('#acct-submit'); await C.waitForTimeout(1500);
    assert.match(await C.textContent('#toast-message'), /最多同时登录 2 台设备/, 'C is told someone was signed out');
    const before = await titles(A);
    await sync(A); await A.waitForTimeout(500);
    assert.match(await A.textContent('#toast-message'), /已在别的设备登录/, 'A is told');
    assert.ok(await A.locator('#acct-out').isVisible(), 'A is signed out'); assert.equal(await A.textContent('#sum-account'), '未登录'); assert.notEqual(await A.getAttribute('#account-dot', 'hidden'), null, 'no green dot when signed out');
    assert.deepEqual(await titles(A), before, 'A keeps its to-dos');
    await sync(B); await B.waitForTimeout(300); assert.ok(await B.evaluate(() => window.SuiSuiAccount.state().signedIn), 'B stays');

    // ---- B signs out; forgot password on A
    await openAccount(B); await B.click('#acct-logout'); await B.waitForTimeout(400);
    assert.ok(await B.locator('#acct-out').isVisible()); assert.ok((await titles(B)).length > 0, 'data stays after signing out');
    await openAccount(A); await A.click('#acct-forgot'); assert.equal(await A.textContent('#acct-legend'), '重设密码');
    await A.fill('#acct-phone', '13800138000'); await A.click('#acct-send'); await A.waitForTimeout(400);
    await A.fill('#acct-code', await A.evaluate(() => window.__suisuiDevCode)); await A.fill('#acct-pw', 'newpw9'); await A.click('#acct-submit'); await A.waitForTimeout(1500);
    assert.ok(await A.locator('#acct-in').isVisible(), 'reset and signed in');
    await A.screenshot({ path: '/tmp/acct-4-devices.png' });
    assert.deepEqual(errs, []);
    console.log('account app ok');
  } catch (e) { console.error(e); console.error(errs.join('\n')); console.error(log.slice(-1500)); process.exitCode = 1; }
  finally { await b.close(); proc.kill(); fs.rmSync(data, { recursive: true, force: true }); }
})();
