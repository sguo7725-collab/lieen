  /* 1.40 更新提醒: the owner publishes a version in the admin (设置 → App 更新提醒); a new build alone never prompts.
     The App asks at most every 3 hours; 「以后再说」 hides that version until a higher one is published.
     Android downloads the new APK inside the App and opens the system installer (data and Pro stay);
     iPhone opens the download page. */
  const UPD_KEY = 'suisui-update';
  const verParts = v => String(v || '').split('.').map(n => parseInt(n, 10) || 0);
  const newer = (a, b) => { const x = verParts(a), y = verParts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  const updStore = () => { try { return JSON.parse(localStorage.getItem(UPD_KEY) || '{}') || {}; } catch { return {}; } };
  const updSave = o => { try { localStorage.setItem(UPD_KEY, JSON.stringify({ ...updStore(), ...o })); } catch {} };
  function installedVersion() {
    try { const v = API.platform === 'android' ? API.native?.version?.() : API.platform === 'ios' ? window.SuiSuiIOS?.appVersion : ''; if (v) return String(v); } catch {}
    return document.querySelector('meta[name=app-version]')?.content || '';
  }
  // show the real version in 设置 → 关于 (the page's own number was not kept up to date)
  { const v = installedVersion(); if (v) { const s = document.getElementById('sum-about'); if (s) s.textContent = v; const a = document.getElementById('about-ver'); if (a) a.textContent = '碎碎清单 ' + v; } }
  // 1.49: inside the App the filing number shown is the App's own (-2A); the web page keeps the website's (-1)
  { const icp = document.getElementById('about-icp'); if (icp && API.platform !== 'web') icp.textContent = '蜀ICP备2026075835号-2A'; }
  // 1.45: which web engine draws the App — a screenshot of 关于 then tells at once whether a phone runs an old one
  { const m = /Chrome\/(\d+)/.exec(navigator.userAgent || ''), a = document.getElementById('about-ver');
    if (m && a && API.platform === 'android') { a.textContent += ` · 网页组件 ${m[1]}`; if (+m[1] < 111) a.title = '网页组件较旧，个别颜色会简化显示；系统更新后会更好'; } }
  let updInfo = null;
  function updLink(href) { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
  function updStatus(text, pct) {
    $('update-status').textContent = text || '';
    const bar = $('update-progress'); bar.hidden = pct == null; if (pct != null) bar.firstElementChild.style.width = Math.max(3, pct) + '%';
  }
  window.suisuiUpdateProgress = p => {
    const btn = $('update-now'); if (!btn || !updInfo) return;
    if (p >= 0 && p <= 100) { btn.disabled = true; btn.textContent = '下载中…'; updStatus(`正在下载新版本 ${p}%`, p); return; }
    btn.disabled = false;
    if (p === 101) { btn.textContent = '重新打开安装'; updStatus('安装界面已经打开，点「安装」或「更新」就好。', 100); return; }
    if (p === 102) { btn.textContent = '已允许，继续安装'; updStatus('请在刚打开的页面里打开「允许安装应用」，再返回碎碎清单，会自动继续安装。', 100); return; }
    btn.textContent = '用浏览器下载';
    btn.dataset.browser = '1';
    updStatus(p === -2 ? '下载地址不对，换用浏览器下载。' : '下载没成功，检查网络后再试，或者用浏览器下载。', null);
  };
  function openUpdate(u, auto) {
    updInfo = u;
    const d = $('update-dialog'); if (!d) return;
    $('update-title').textContent = `有新版本 ${u.version}`;
    const notes = String(u.notes || '').split('\n').map(x => x.trim()).filter(Boolean);
    $('update-notes').replaceChildren(...notes.map(t => { const li = document.createElement('li'); li.textContent = t.replace(/^(\d+[.、)）]|[·•●・\-*—])\s*/, ''); return li; }));
    $('update-notes').hidden = !notes.length;
    $('update-keep').textContent = API.platform === 'ios' ? '下载页会在浏览器里打开，按页面提示更新。' : '直接装在现在的 App 上，待办和会员都会保留。';
    const btn = $('update-now'); btn.disabled = false; btn.textContent = '立即更新'; delete btn.dataset.browser;
    $('update-later').hidden = !!u.force;
    updStatus('', null);
    if (!d.open) { d.showModal(); btn.focus(); }
    if (auto) updSave({ shown: u.version, shownAt: Date.now() });
  }
  $('update-now')?.addEventListener('click', () => {
    const u = updInfo; if (!u) return;
    const btn = $('update-now');
    if (API.platform === 'ios') { updLink(u.ios); return; }
    if (btn.dataset.browser || typeof API.native?.downloadUpdate !== 'function') { updLink(u.apk); return; }
    btn.disabled = true; btn.textContent = '下载中…'; updStatus('正在下载新版本 0%', 0);
    try { API.native.downloadUpdate(u.apk); } catch { window.suisuiUpdateProgress(-1); }
  });
  $('update-later')?.addEventListener('click', () => { if (updInfo) updSave({ skip: updInfo.version }); $('update-dialog').close(); });
  $('update-dialog')?.addEventListener('cancel', e => { if (updInfo?.force) e.preventDefault(); else if (updInfo) updSave({ skip: updInfo.version }); });
  $('about-update')?.addEventListener('click', () => { const u = updStore().known; if (u) { $('about-dialog')?.close(); openUpdate(u, false); } });
  function showKnown() {
    const u = updStore().known, btn = $('about-update'), sum = $('sum-about');
    const has = !!(u && newer(u.version, installedVersion()));
    if (btn) { btn.hidden = !has; if (has) btn.textContent = `更新到 ${u.version}`; }
    if (sum && has) { sum.textContent = `有新版本 ${u.version}`; sum.classList.add('has-update'); }
  }
  /* 1.48: ask the server on every start and again when the App comes back after 30 minutes (it was every 3 hours,
     so a notice published right after someone opened the App reached them only hours later). */
  async function checkUpdate(fresh = false) {
    if (API.lockMode || API.isPreview || API.platform === 'web') return;
    const test = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? window.__suisuiTestUpdateConfig : null;
    if (!LIVE && !test) return;
    const st = updStore();
    let u = null;
    if (!test && !fresh && Date.now() - (st.checkedAt || 0) < 30 * 60e3) u = st.known || null;
    else {
      try {
        const cfg = test ? await test() : await (await fetch(SERVER + '/api/config?qr=plans', { cache: 'no-store' })).json();
        u = cfg && cfg.update && cfg.update.version ? { version: String(cfg.update.version), notes: String(cfg.update.notes || ''), force: !!cfg.update.force, apk: String(cfg.update.apk || ''), ios: String(cfg.update.ios || '') } : null;
        updSave({ checkedAt: Date.now(), known: u });
      } catch { return; }
    }
    showKnown();
    if (!u || !newer(u.version, installedVersion())) return;
    const seen = updStore();
    if (!u.force && seen.skip === u.version) return;
    // closed without choosing: ask again the next day, not on every opening
    if (!u.force && seen.shown === u.version && Date.now() - (seen.shownAt || 0) < 20 * 36e5) return;
    // wait until nothing else is open (first-run guide, restore prompt), then ask once
    let tries = 0;
    const ask = () => { if (document.querySelector('dialog[open]')) { if (++tries < 120) setTimeout(ask, 2000); return; } openUpdate(u, true); };
    ask();
  }
  setTimeout(() => checkUpdate(true), 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && updInfo?.force && !$('update-dialog').open) openUpdate(updInfo, false); });
