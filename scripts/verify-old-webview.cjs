// Simulates an old Android System WebView (before Chrome 105): every declaration with color-mix()/svh and every rule
// with :has() is dropped, as such an engine does. With the build's fallbacks the App must still look like a current
// engine (screens compared pixel by pixel with a tolerance); without them it visibly differs.
const { chromium, url, launchOptions } = require('./test-environment.cjs');
const assert = require('node:assert/strict');
const day = new Date().toISOString().slice(0, 10);
const rec = theme => JSON.stringify({ schema: 2, rev: 2, day, archive: [], log: [], groups: [{ id: 'work', name: '工作', color: '#2f6fd0', icon: 'briefcase' }, { id: 'life', name: '生活', color: '#2f9e6a', icon: 'house' }],
  tasks: [['a', '写周报', 'work', false], ['b', '交房租', 'life', false], ['c', '买猫粮', 'life', true]].map(([id, title, group, done]) => ({ id, title, group, done, completedAt: done ? 1 : 0, createdAt: 1, date: '', repeat: 'none', pinned: false })),
  settings: { palette2: true, firstUse: 1, tipsSeen: true, uiStyle: theme, motion: false } });
function oldEngine(css, keepFallbacks) {
  if (!keepFallbacks) css = css.replace(/\/\*fb-has\*\/[\s\S]*?\/\*fb-end\*\//g, '').replace(/[\w-]+:[^;{}]*\/\*fb\*\/;/g, '');
  else css = css.replace(/\/\*fb-has\*\/@supports not selector\(:has\(a\)\)\{([\s\S]*?)\}\/\*fb-end\*\//g, '$1');
  css = css.replace(/([{;])\s*[\w-]+\s*:[^;{}]*(?:color-mix\(|\dsvh)[^;{}]*(?=[;}])/g, '$1');      // dropped declarations
  css = css.replace(/(^|[}{])([^{}@]*:has\([^{}]*)\{[^{}]*\}/g, '$1');                              // dropped rules
  return css;
}
async function shot(b, mode, theme, path) {
  const c = await b.newContext({ demo: false, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  if (mode !== 'new') await c.route(/\.css(\?.*)?$/, async route => { const r = await route.fetch(); route.fulfill({ response: r, body: oldEngine(await r.text(), mode === 'old+fb') }); });
  await c.addInitScript(([raw, force]) => { window.SUISUI_FORCE_HAS_LITE = force; window.SuiSuiAndroid = { load: () => raw, save: j => { raw = j; return true }, isLockMode: () => location.search.includes('lock'), notificationsAllowed: () => true, permissions: () => '{"notifications":true,"overlay":true}', unlock: () => {}, version: () => '1.45.0', autoBackup: () => true }; }, [rec(theme), mode === 'old+fb']);
  const p = await c.newPage(); await p.goto(url + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(200);
  const buf = await p.screenshot(); await c.close(); return buf;
}
let cmp;
async function diff(a, b) {
  return cmp.evaluate(async ([x, y]) => {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const [A, B] = await Promise.all([load(x), load(y)]);
    const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const d1 = px(A), d2 = px(B); let n = 0;
    for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 48) n++;
    return n / (A.width * A.height);
  }, [a.toString('base64'), b.toString('base64')]);
}
(async () => {
  const b = await chromium.launch(launchOptions); const fs = require('fs'); cmp = await (await b.newContext()).newPage();
  const rows = [];
  for (const theme of ['glass', 'night', 'paper']) for (const [name, path] of [['lock', '/?mode=lock'], ['home', '/']]) {
    const now = await shot(b, 'new', theme, path), old = await shot(b, 'old', theme, path), fixed = await shot(b, 'old+fb', theme, path);
    fs.writeFileSync(`/tmp/ow-${theme}-${name}-new.png`, now); fs.writeFileSync(`/tmp/ow-${theme}-${name}-old.png`, old); fs.writeFileSync(`/tmp/ow-${theme}-${name}-fixed.png`, fixed);
    const before = await diff(now, old), after = await diff(now, fixed); rows.push([theme, name, before, after]);
    console.log(`${theme}/${name}: old engine differs ${(before * 100).toFixed(2)}% of the screen → with fallbacks ${(after * 100).toFixed(2)}%`);
  }
  for (const [theme, name, before, after] of rows) assert.ok(after <= Math.max(0.004, before * 0.5), `${theme}/${name}: fallbacks should bring an old engine close to a current one`);
  console.log('PASS: old WebView simulation'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
