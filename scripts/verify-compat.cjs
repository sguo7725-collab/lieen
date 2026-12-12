// 1.46: old phones. (1) every script parses at the Chrome 80 level (ES2020), compat.js and the watchdog at ES2017;
// (2) with the newer functions removed, as an old engine lacks them, the App still starts and works;
// (3) when the App does fail to start, a clear message replaces the frozen screen (with 进入手机 on the lock screen).
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'app');
let acorn = null;
for (const p of ['acorn', '/opt/node-tools/node_modules/acorn', '/opt/npm-tools/node_modules/acorn']) { try { acorn = require(p); break; } catch { /* next */ } }
(async () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  if (acorn) {
    const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).concat(['sw.js']);
    for (const s of scripts) acorn.parse(fs.readFileSync(path.join(APP, s), 'utf8'), { ecmaVersion: s === 'compat.js' ? 2017 : 2020, sourceType: 'script' });
    const inline = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
    acorn.parse(inline, { ecmaVersion: 2017, sourceType: 'script' });
    console.log(`parse: ${scripts.length} scripts at ES2020, compat + watchdog at ES2017`);
  } else console.log('parse: acorn not found, skipped');
  const b = await chromium.launch(launchOptions);
  const strip = () => {
    delete window.structuredClone; delete Array.prototype.findLast; delete Array.prototype.findLastIndex; delete Array.prototype.at; delete String.prototype.at;
    delete String.prototype.replaceAll; delete Object.hasOwn; delete Element.prototype.replaceChildren; delete Element.prototype.getAnimations; delete DocumentFragment.prototype.replaceChildren;
    try { delete Crypto.prototype.randomUUID; } catch { /* */ }
  };
  // (2) old engine functions missing
  {
    const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 } }); await c.addInitScript(strip);
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
    assert.equal(await p.evaluate(() => window.suisuiBooted), true, 'starts without the newer functions');
    assert.equal(await p.locator('#boot-fail').count(), 0);
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    const s = await p.evaluate(() => window.suisui && typeof window.suisui.state === 'function');
    assert.deepEqual(errs, [], 'no errors on an old engine'); console.log('old engine functions: App starts, no errors'); await c.close();
  }
  // (3) a failed start shows a message
  for (const lock of [false, true]) {
    const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 } });
    await c.addInitScript(lock => { window.__unlock = []; window.SuiSuiAndroid = { load: () => '', save: () => true, isLockMode: () => lock, unlock: o => window.__unlock.push(o), notificationsAllowed: () => true, permissions: () => '{}', version: () => 't' }; }, lock);
    await c.route(/\/app\.js(\?.*)?$/, async route => { const r = await route.fetch(); route.fulfill({ response: r, body: 'throw new Error("boom at start");\n' + await r.text() }); });
    const p = await c.newPage(); await p.goto(url + (lock ? '/?mode=lock' : '/'), { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    assert.equal(await p.locator('#boot-fail').count(), 1, 'failed start → message');
    assert.match(await p.locator('#boot-fail').innerText(), /没能正常打开[\s\S]*待办都还在[\s\S]*boom at start/);
    if (lock) { await p.locator('#boot-fail button', { hasText: '进入手机' }).click(); assert.deepEqual(await p.evaluate(() => window.__unlock), [false], 'lock screen: a way into the phone'); }
    await p.screenshot({ path: `/tmp/boot-fail-${lock ? 'lock' : 'app'}.png` }); await c.close();
  }
  console.log('PASS: old phones start; a failed start explains itself'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
