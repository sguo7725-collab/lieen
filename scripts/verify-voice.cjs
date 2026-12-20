// 1.49 说一句就添加：拆分、安卓桥接、没有识别时的提示
const assert = require('node:assert/strict');
const { chromium, url, launchOptions } = require('./test-environment.cjs');
(async () => {
  const b = await chromium.launch(launchOptions);
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { window.__asked = 0; });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await p.click('#fab-add');
  assert.ok(await p.isVisible('#voice-button'));
  // no recogniser in this browser → tip, input focused
  await p.evaluate(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  await p.click('#voice-button');
  assert.match(await p.textContent('#toast-message'), /话筒键/);
  // Android bridge: voice() true, the result comes back later
  await p.evaluate(() => { window.SuiSuiAndroid = { ...(window.SuiSuiAndroid || {}), voice: () => { window.__asked++; return true; } }; });
  await p.click('#voice-button');
  assert.equal(await p.evaluate(() => window.__asked), 1);
  const before = await p.evaluate(() => window.suisui.pro.state.tasks.length);
  await p.evaluate(() => window.suisuiVoiceResult('明天下午三点开会，然后给妈妈打电话；还有交水电费。'));
  const r = await p.evaluate(n => window.suisui.pro.state.tasks.slice(n).map(t => ({ title: t.title, date: t.date, time: t.time })), before);
  assert.equal(r.length, 3, JSON.stringify(r));
  assert.equal(r[0].title, '开会'); assert.equal(r[0].time, '15:00'); assert.ok(r[0].date);
  assert.deepEqual(r.slice(1).map(t => t.title), ['给妈妈打电话', '交水电费']);
  assert.equal(r[1].date, ''); assert.equal(r[1].time, '', 'the date of the first does not stick to the next');
  assert.match(await p.textContent('#toast-message'), /已添加 3 件/);
  // one thing, with a comma: goes into the box to check, not added yet
  const n2 = await p.evaluate(() => window.suisui.pro.state.tasks.length);
  await p.evaluate(() => window.suisuiVoiceResult('周五下午，去医院拿报告'));
  assert.equal(await p.evaluate(() => window.suisui.pro.state.tasks.length), n2);
  assert.equal(await p.inputValue('#task-input'), '周五下午，去医院拿报告');
  // nothing recognised / cancelled
  await p.evaluate(() => window.suisuiVoiceResult(''));
  assert.deepEqual(errs, []);
  await b.close(); console.log('voice ok');
})().catch(e => { console.error(e); process.exit(1); });
