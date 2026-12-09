const { chromium, url, launchOptions } = require('./test-environment.cjs');
(async () => {
  const b = await chromium.launch(launchOptions);
  for (const [name, density, n] of [['scroll', 'comfortable', 16], ['fit', 'fit', 16], ['fit6', 'fit', 6]]) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await c.addInitScript(([density, n]) => { const st = { raw: sessionStorage.getItem('n') || '' }; window.__native = st; window.__cfg = { density, n };
      window.SuiSuiAndroid = { load: () => st.raw, save: j => { st.raw = j; sessionStorage.setItem('n', j); return true; }, notificationsAllowed: () => true, isLockMode: () => true, permissions: () => '{}', unlock: () => {}, version: () => 't' }; }, [density, n]);
    const p = await c.newPage(); p.on('pageerror', e => console.log(name, 'ERR', e.message));
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.evaluate(() => { const r = JSON.parse(window.__native.raw); const { density, n } = window.__cfg; r.settings.density = density; r.settings.exitHintShows = 5;
      const gs = r.groups.map(g => g.id); r.tasks = Array.from({ length: n }, (_, i) => ({ id: 't' + i, title: ['背单词 30 个', '吃药', '回复邮件', '健身 40 分钟', '整理房间', '给妈妈打电话', '写周报', '取快递'][i % 8] + (i >= 8 ? ' ' + i : ''), group: gs[i % gs.length], duration: 0, time: '', ring: false, durRing: false, repeat: i % 3 ? 'none' : 'daily', repeatDay: 1, date: '', createdAt: Date.now() - i, done: false, subtasks: [] }));
      window.__native.raw = JSON.stringify(r); sessionStorage.setItem('n', window.__native.raw); });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(900);
    const m = await p.evaluate(() => { const l = document.getElementById('activity-list'); return { sh: l.scrollHeight, ch: l.clientHeight, fit: getComputedStyle(document.getElementById('activity')).getPropertyValue('--fit') }; });
    console.log(name, JSON.stringify(m)); if (name === 'fit' && m.sh > m.ch + 2) throw new Error('全部显示: 16 to-dos should fit without scrolling'); if (name === 'fit6' && m.fit.trim() !== '1') throw new Error('全部显示: a short list keeps the normal size');
    await c.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
