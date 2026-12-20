// 1.49 问题上报：App 里的脚本错误、启动失败记录、安卓的闪退/卡死记录发到后台；同一设备同一问题一天只记一次；
// 后台「问题」页按问题汇总（设备数、次数、机型、版本），不含待办内容。
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const PORT = 9300 + Math.floor(Math.random() * 100), SERVER = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'suisui-rep-'));

(async () => {
  const proc = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: data, NO_BACKUP: '1', HOST: '127.0.0.1' } });
  let log = ''; proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50 && !/设置口令是/.test(log); i++) await new Promise(r => setTimeout(r, 100));
  const setupToken = /设置口令是\s+(\S+)/.exec(log)?.[1];
  let cookie = '';
  const admin = async (p, method = 'GET', body) => {
    const r = await fetch(SERVER + '/admin/api' + p, { method, headers: { 'content-type': 'application/json', 'x-suisui-admin': '1', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]; return r.json();
  };
  const report = body => fetch(SERVER + '/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const b = await chromium.launch(launchOptions);
  try {
    await admin('/setup', 'POST', { token: setupToken, password: 'correct horse battery' });
    // server: grouping and once-per-device-per-day
    assert.equal((await report({ device: 'd1', platform: 'android', model: 'Redmi K70', version: '1.48', reports: [{ kind: 'anr', msg: 'Input dispatching timed out', stack: 'main thread…' }] })).ok, true);
    await report({ device: 'd1', platform: 'android', model: 'Redmi K70', version: '1.48', reports: [{ kind: 'anr', msg: 'Input dispatching timed out' }] });
    await report({ device: 'd2', platform: 'android', model: 'OPPO Reno', version: '1.47.1', reports: [{ kind: 'anr', msg: 'Input dispatching timed out' }, { kind: 'bogus', msg: 'x' }] });
    let s = await admin('/reports?days=7');
    const anr = s.groups.find(g => g.kind === 'anr');
    assert.equal(anr.devices, 2); assert.equal(anr.times, 3); assert.ok(anr.models.some(m => /Redmi K70/.test(m))); assert.equal(anr.stack, 'main thread…');
    assert.ok(!s.groups.some(g => g.kind === 'bogus'), 'unknown kinds are dropped');
    assert.equal(await fetch(SERVER + '/admin/api/reports', { headers: { 'x-suisui-admin': '1' } }).then(r => r.status), 401, 'admin only');

    // app: a script error and a saved start-up failure reach the server, with no to-do text
    const { kty, crv, x, y } = crypto.createPublicKey(crypto.createPrivateKey(fs.readFileSync(path.join(data, 'license-key.pem')))).export({ format: 'jwk' });
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(conf => {
      window.SUISUI_PRO_CONFIG = conf;
      if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('suisui-problems', JSON.stringify([{ kind: 'boot-slow', msg: '启动超过 15 秒', at: Date.now() }])); }
    }, { server: SERVER, publicKey: { kty, crv, x, y } });
    const p = await c.newPage(); p.on('pageerror', () => {});
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.evaluate(() => setTimeout(() => { throw new Error('test boom 42'); }, 0));
    await p.waitForTimeout(5200);
    s = await admin('/reports?days=1');
    assert.ok(s.groups.some(g => g.kind === 'error' && /test boom/.test(g.msg)), 'script error reported');
    assert.ok(s.groups.some(g => g.kind === 'boot-slow'), 'the saved start-up failure is sent on the next start');
    assert.equal(await p.evaluate(() => localStorage.getItem('suisui-problems')), null, 'and then forgotten');
    console.log('reports ok');
  } catch (e) { console.error(e); console.error(log.slice(-1500)); process.exitCode = 1; }
  finally { await b.close(); proc.kill(); fs.rmSync(data, { recursive: true, force: true }); }
})();
