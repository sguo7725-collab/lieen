  /* ---------- 1.48 账号与同步 ----------
     手机号 + 验证码 / 密码登录（服务器 server/accounts.mjs）。登录可选：不登录照常只存在本机。
     同步按条进行：待办、历史、分组、完成记录、排序和少量设置各是一条。这台设备记着上次同步时每条的指纹（shadow），
     每次只推变了的、删了的；再拿回别的设备的改动。后写到服务器的为准。第一次登录先拿账号里的，再把本机独有的推上去（合并）。
     计时、壁纸照片、锁屏开关这些只跟这台设备有关，不同步。 */
  const ACCT = String(CFG.server || CFG.accountServer || '').replace(/\/$/, '');
  const ACCT_ON = !!ACCT && !API.isPreview && !SHOW;
  const ACCT_KEY = 'suisui-account', SHADOW_KEY = 'suisui-sync-shadow';
  const SYNC_SETTINGS = ['accent', 'uiStyle', 'lang', 'density', 'font', 'textSize', 'autoArchive', 'motion', 'cardMaterial', 'cardColor', 'cardText', 'cardTransparency', 'remindRing', 'lockPrivacy'];
  const jget = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const jset = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
  const acct = () => jget(ACCT_KEY);
  const fnv = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + '.' + str.length.toString(36); };
  const keyOf = c => c.kind + ':' + c.id;

  function snapshot() {
    const st = API.state, out = new Map();
    const put = (kind, id, data) => out.set(kind + ':' + id, { kind, id, data });
    st.tasks.forEach(t => put('task', t.id, t));
    st.archive.forEach(t => put('archive', t.id, t));
    st.groups.forEach(g => put('group', g.id, g));
    (st.log || []).forEach(e => put('log', `${e.id}@${e.at}`, e));
    put('meta', 'taskOrder', st.tasks.map(t => t.id));
    put('meta', 'groupOrder', st.groups.map(g => g.id));
    put('meta', 'settings', Object.fromEntries(SYNC_SETTINGS.filter(k => k in st.settings).map(k => [k, st.settings[k]])));
    const pic = avatar(); if (pic) put('meta', 'avatar', pic);
    return out;
  }
  function diff(snap, keys) {
    const out = [];
    for (const [k, v] of snap) { const h = fnv(JSON.stringify(v.data)); if (keys[k] !== h) out.push({ ...v, h }); }
    for (const k in keys) if (!snap.has(k)) { const i = k.indexOf(':'); out.push({ kind: k.slice(0, i), id: k.slice(i + 1), deleted: true }); }
    return out;
  }
  function reorder(arr, ids) {
    const pos = new Map(ids.map((id, i) => [id, i])), was = new Map(arr.map((x, i) => [x.id, i]));
    const at = x => pos.has(x.id) ? pos.get(x.id) : 1e6 + was.get(x.id);
    arr.sort((a, b) => at(a) - at(b));
  }
  /** Other devices' changes into this device's state. Returns whether anything changed. */
  function applyRemote(list) {
    const st = API.state; let touched = false, taskOrder = null, groupOrder = null;
    for (const c of list) {
      if (c.kind === 'task' || c.kind === 'archive') {
        const arr = c.kind === 'task' ? st.tasks : st.archive, i = arr.findIndex(t => t.id === c.id);
        if (c.deleted) { if (i >= 0) { arr.splice(i, 1); touched = true; } continue; }
        const t = c.kind === 'task' ? API.normalizeTask(c.data) : API.normalizeArchived(c.data);
        if (!t || t.id !== c.id) continue;
        if (i >= 0) arr[i] = t; else arr.push(t);
        touched = true;
      } else if (c.kind === 'group') {
        const i = st.groups.findIndex(g => g.id === c.id);
        if (c.deleted) { if (i >= 0 && st.groups.length > 1) { st.groups.splice(i, 1); touched = true; } continue; }
        const g = c.data && c.data.id === c.id ? API.normalizeGroups([c.data])[0] : null;
        if (!g || g.id !== c.id) continue;
        if (i >= 0) st.groups[i] = g; else if (st.groups.length < 12) st.groups.push(g);
        touched = true;
      } else if (c.kind === 'log') {
        st.log = st.log || [];
        const i = st.log.findIndex(e => `${e.id}@${e.at}` === c.id);
        if (c.deleted) { if (i >= 0) { st.log.splice(i, 1); touched = true; } continue; }
        const e = API.normalizeLog([c.data])[0]; if (!e) continue;
        if (i >= 0) st.log[i] = e; else st.log.push(e);
        touched = true;
      } else if (c.kind === 'meta' && !c.deleted) {
        if (c.id === 'taskOrder' && Array.isArray(c.data)) taskOrder = c.data;
        else if (c.id === 'groupOrder' && Array.isArray(c.data)) groupOrder = c.data;
        else if (c.id === 'avatar' && typeof c.data === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(c.data)) { try { localStorage.setItem(AVATAR_KEY, c.data); } catch { /* full */ } renderAvatar(); }
        else if (c.id === 'settings' && c.data && typeof c.data === 'object') {
          const pick = Object.fromEntries(SYNC_SETTINGS.filter(k => k in c.data).map(k => [k, c.data[k]]));
          if (Object.keys(pick).length) { st.settings = API.cleanSettings({ ...st.settings, ...pick }); touched = true; }
        }
      }
    }
    if (taskOrder) { reorder(st.tasks, taskOrder); touched = true; }
    if (groupOrder) { reorder(st.groups, groupOrder); touched = true; }
    if (touched) {
      st.log?.sort((a, b) => a.at - b.at);
      if (st.timer && !st.tasks.some(t => t.id === st.timer.id && !t.done)) st.timer = null;
    }
    return touched;
  }

  /* ---------- 头像：从相册选一张，裁成 160×160 的方图存在本机；登录后也跟着账号同步 ---------- */
  const AVATAR_KEY = 'suisui-avatar';
  const avatar = () => { try { return localStorage.getItem(AVATAR_KEY) || ''; } catch { return ''; } };
  function renderAvatar() {
    const src = avatar();
    for (const [img, ph] of [[$('acct-avatar-img'), document.querySelector('#acct-avatar .acct-avatar-ph')], [$('account-entry-img'), document.querySelector('#account-entry .account-ph')]]) {
      if (!img) continue;
      img.hidden = !src; if (src) img.src = src; if (ph) ph.style.display = src ? 'none' : '';
    }
  }
  function squareAvatar(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const side = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 160;
        c.getContext('2d').drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, 160, 160);
        URL.revokeObjectURL(url);
        let q = 0.82, out = c.toDataURL('image/jpeg', q);
        while (out.length > 18000 && q > 0.4) { q -= 0.12; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('这张图片打不开，换一张试试')); };
      im.src = url;
    });
  }
  $('acct-avatar')?.addEventListener('click', () => $('acct-avatar-file').click());
  $('acct-avatar-file')?.addEventListener('change', async ev => {
    const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
    if (!/^image\//.test(f.type) || f.size > 15 * 1024 * 1024) { API.showToast('请选一张照片'); return; }
    try { const data = await squareAvatar(f); localStorage.setItem(AVATAR_KEY, data); renderAvatar(); API.showToast('头像已更换'); window.dispatchEvent(new Event('suisui:saved')); }
    catch (e) { API.showToast(e.message); }
  });

  /* ---------- talking to the server ---------- */
  const appVersion = () => document.querySelector('meta[name=app-version]')?.content || '';
  async function acctCall(path, body = {}) {
    let r;
    try {
      r = await fetch(ACCT + path, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ device: deviceId(), hw: hardwareId(), platform: API.platform, model: deviceModel() || ({ android: '安卓手机', ios: 'iPhone', web: '网页版' }[API.platform] || ''), version: appVersion(), ...body }) });
    } catch { throw Object.assign(new Error('连不上服务器，检查网络后再试'), { code: 'offline' }); }
    let j = {}; try { j = await r.json(); } catch { /* not json */ }
    if (!r.ok) throw Object.assign(new Error(j.message || '服务器暂时不可用，稍后再试'), { code: j.error || 'http', wait: j.wait });
    return j;
  }

  /* ---------- sync ---------- */
  let syncing = null, again = 0, lastSync = 0, syncErr = '', firstNote = '', kickedNote = '';
  async function syncNow(reason = '') {
    const a = acct(); if (!ACCT_ON || !a?.token) return;
    if (syncing) { again = Math.max(again, 1); return syncing; }
    // someone is typing in a sheet: come back when it is closed, so nothing changes under their fingers
    if (document.querySelector('dialog[open]')) { setTimeout(() => syncNow(reason), 4000); return; }
    const shadow = jget(SHADOW_KEY), first = !shadow?.keys;
    const keys = first ? {} : { ...shadow.keys };
    const local = first ? [] : diff(snapshot(), keys);
    if (reason === 'saved' && !local.length) return;
    syncing = (async () => {
      try {
        const pushed = new Map(local.map(c => [keyOf(c), c]));
        let rev = first ? 0 : Number(a.rev) || 0, more = true, body = local.map(c => c.deleted ? { kind: c.kind, id: c.id, deleted: true } : { kind: c.kind, id: c.id, data: c.data });
        const last = new Map();
        while (more) {
          const r = await acctCall('/api/sync', { token: a.token, since: rev, changes: body });
          for (const c of r.changes || []) last.set(keyOf(c), c);
          rev = r.rev; more = !!r.more; body = [];
        }
        for (const [k, c] of pushed) if (c.deleted) delete keys[k]; else keys[k] = c.h;
        // what came back from our own push is not news (and must not undo an edit made while we waited)
        const news = [...last.values()].filter(c => {
          const p = pushed.get(keyOf(c)); if (!p) return true;
          return p.deleted ? !c.deleted : (c.deleted || JSON.stringify(c.data) !== JSON.stringify(p.data));
        });
        const before = first ? API.state.tasks.length : 0;
        const changed = applyRemote(news);
        const after = snapshot();
        for (const c of news) { const k = keyOf(c); if (after.has(k)) keys[k] = fnv(JSON.stringify(after.get(k).data)); else delete keys[k]; }
        jset(SHADOW_KEY, { keys });
        const cur = acct(); if (cur?.token === a.token) jset(ACCT_KEY, { ...cur, rev });
        if (changed) { API.closeEdit?.(); API.render(); API.applySettings(); API.save(); }
        lastSync = Date.now(); syncErr = '';
        if (first) {
          const fromAcct = news.filter(c => c.kind === 'task' && !c.deleted).length;
          firstNote = fromAcct || before ? `已同步：账号里 ${fromAcct} 件待办${before ? `，本机 ${before} 件已合并上传` : ''}` : '已开启同步';
          API.showToast(firstNote + kickedNote); kickedNote = '';
        }
        if (first || diff(snapshot(), keys).length) again = Math.max(again, 1);
      } catch (e) {
        if (e.code === 'kicked' || e.code === 'signed_out') { signedOut(e.code === 'kicked' ? e.message : '登录已失效，请重新登录'); return; }
        syncErr = e.code === 'offline' ? '没有网络，联网后会自动同步' : e.message || '同步失败，稍后会再试';
      } finally {
        syncing = null; renderAccount();
        if (again > 0 && again < 4) { again++; setTimeout(() => syncNow('again'), 300); } else again = 0;
      }
    })();
    return syncing;
  }
  let saveTimer = 0;
  window.addEventListener('suisui:saved', () => { if (!acct()?.token) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => syncNow('saved'), 1500); });
  if (ACCT_ON) {
    setTimeout(() => syncNow('start'), 1200);
    setInterval(() => { if (!document.hidden) syncNow('poll'); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow('show'); });
    window.addEventListener('online', () => syncNow('online'));
  }

  /* ---------- signing in and out ---------- */
  function signedIn(r) {
    jset(ACCT_KEY, { token: r.token, phone: r.phone, rev: 0, at: Date.now() });
    jset(SHADOW_KEY, null); // first sync after signing in = merge
    lastSync = 0; syncErr = '';
    // the account's Pro, unless this phone already has its own
    if (r.licence && LIVE && !(info().owned && licenceForThisDevice(info().licence))) takeLicence(r, 'account').catch(() => {});
    kickedNote = r.kicked ? `。账号最多同时登录 2 台设备，${r.kicked} 已退出` : '';
    API.showToast(r.kicked ? `已登录。账号最多同时登录 2 台设备，${r.kicked} 已退出` : r.created ? '注册成功，正在同步' : '登录成功，正在同步');
    acctForm.reset(); setMode('pw');
    renderAccount(); loadMe(); syncNow('login');
  }
  function signedOut(message) {
    jset(ACCT_KEY, null); jset(SHADOW_KEY, null);
    devices = []; lastSync = 0; syncErr = '';
    if (info().via === 'account') { const i = info(); i.owned = false; delete i.licence; delete i.lid; persist(); applyTheme(); refreshAll(); }
    renderAccount();
    if (message) API.showToast(message);
  }

  /* ---------- the 账号 page ---------- */
  let mode = 'code', ticket = '', devices = [], sendTimer = 0, sendPurpose = 'login';
  const acctForm = $('acct-form');
  const MODES = {
    pw: { tab: 'login', legend: '登录 / 注册', submit: '登录', show: ['phone', 'pw'], pwLabel: '密码', pwAuto: 'current-password', switchTo: 'code', switchText: '用验证码登录' },
    code: { tab: 'login', legend: '登录 / 注册', submit: '登录', show: ['phone', 'code'], switchTo: 'pw', switchText: '用密码登录' },
    reg: { tab: 'reg', legend: '登录 / 注册', submit: '注册', show: ['phone', 'code', 'pw'], pwLabel: '设密码', pwAuto: 'new-password', purpose: 'register', lead: '用手机号注册，收到验证码后设一个至少 6 位的密码。注册后待办会自动同步到你登录的设备。' },
    setpw: { legend: '设置登录密码', submit: '完成注册', show: ['pw'], pwLabel: '设密码', pwAuto: 'new-password', lead: '验证成功。给账号设一个登录密码，至少 6 位，以后验证码和密码都能登录。' },
    reset: { legend: '重设密码', submit: '重设并登录', show: ['phone', 'code', 'pw'], pwLabel: '新密码', pwAuto: 'new-password', purpose: 'reset', lead: '用手机验证码重设密码，设好后直接登录。' },
  };
  const LEAD = $('acct-lead')?.textContent || '';
  function setMode(m) {
    mode = m; const d = MODES[m];
    $('acct-legend').textContent = d.legend; $('acct-submit').textContent = d.submit;
    $('acct-lead').textContent = d.lead || LEAD;
    $('acct-tabs').hidden = !d.tab;
    document.querySelectorAll('#acct-tabs [data-acct-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.acctTab === d.tab)));
    document.querySelectorAll('#acct-form .acct-field').forEach(f => { f.hidden = !d.show.includes(f.dataset.for); });
    if (d.pwLabel) { $('acct-pw-label').textContent = d.pwLabel; $('acct-pw').autocomplete = d.pwAuto; $('acct-pw').placeholder = '至少 6 位'; }
    $('acct-switch').hidden = !d.switchTo; if (d.switchTo) $('acct-switch').textContent = d.switchText;
    $('acct-forgot').hidden = d.tab !== 'login'; $('acct-back').hidden = d.tab === 'login' || d.tab === 'reg';
    // the server counts the minute per purpose (login / reset): switching purpose frees the button
    const purpose = m === 'reset' ? 'reset' : 'login';
    if (purpose !== sendPurpose) { clearInterval(sendTimer); sendPurpose = purpose; const b = $('acct-send'); b.disabled = false; b.textContent = '获取验证码'; }
    showErr('');
  }
  function showErr(text, el = 'acct-error') { const e = $(el); if (!e) return; e.textContent = text; e.hidden = !text; }
  const phoneVal = () => $('acct-phone').value.replace(/\D/g, '');
  function ago(t) { const s = (Date.now() - t) / 1000; return s < 60 ? '刚刚' : s < 3600 ? `${Math.floor(s / 60)} 分钟前` : new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }); }
  function renderAccount() {
    const row = $('account-row'); if (!row) return;
    row.hidden = !ACCT_ON;
    const entry = $('account-entry'); if (entry) entry.hidden = !ACCT_ON;
    if (!ACCT_ON) return;
    const a = acct();
    if (entry) { entry.classList.toggle('signed-in', !!a?.token); $('account-dot').hidden = !a?.token; entry.setAttribute('aria-label', a?.token ? `账号 ${a.phone}` : '登录 / 注册'); }
    $('sum-account').textContent = a?.token ? a.phone : '未登录';
    // 数据 page and its row: no longer 「只存在这台设备上」 once the account syncs
    const dataVal = document.querySelector('[data-settings-page=data] .row-value'); if (dataVal) dataVal.textContent = a?.token ? '已同步' : '仅本机';
    const note = document.querySelector('.settings-page[data-page=data] .backup-head small');
    if (note) { note.dataset.local = note.dataset.local || note.textContent; note.textContent = a?.token ? '已登录账号：待办会自动同步到你登录的设备，换手机登录同一个账号就能找回。也可以另外导出一份备份。' : note.dataset.local; }
    $('acct-out').hidden = !!a?.token; $('acct-in').hidden = !a?.token;
    renderAvatar();
    $('acct-name').textContent = a?.token ? a.phone : '未登录';
    $('acct-sync-now').hidden = !a?.token;
    if (!a?.token) { $('acct-sync-state').textContent = '登录后，待办在你的设备之间同步'; return; }
    $('acct-sync-state').textContent = syncing && !lastSync ? '正在同步…' : syncErr || (lastSync ? `已同步 · ${ago(lastSync)}` : '已开启同步');
    $('acct-dev-count').textContent = devices.length ? `${devices.length}/2` : '';
    $('acct-devices').replaceChildren(...devices.map(d => {
      const el = document.createElement('div'); el.className = 'acct-device';
      el.innerHTML = `<i data-lucide="${d.platform === 'web' ? 'monitor' : 'smartphone'}"></i><div><b></b><small></small></div>`;
      el.querySelector('b').textContent = d.model || ({ android: '安卓手机', ios: 'iPhone', web: '网页版' }[d.platform] || '设备');
      el.querySelector('small').textContent = d.me ? '这台设备' : `最近使用 ${new Date(d.lastSeen).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}`;
      if (!d.me) { const b = document.createElement('button'); b.type = 'button'; b.className = 'text-button'; b.textContent = '让它退出'; b.dataset.removeDevice = d.id; el.append(b); }
      return el;
    }));
    API.icons($('acct-devices'));
  }
  async function loadMe() {
    const a = acct(); if (!a?.token) return;
    try { const r = await acctCall('/api/account/me', { token: a.token }); devices = r.devices || []; renderAccount(); }
    catch (e) { if (e.code === 'kicked' || e.code === 'signed_out') signedOut(e.code === 'kicked' ? e.message : '登录已失效，请重新登录'); }
  }
  if (ACCT_ON) document.documentElement.classList.add('has-account');
  $('acct-review')?.addEventListener('click', () => {
    document.querySelector('.nav-button[data-view=tasks]')?.click();
    setTimeout(() => $('open-review')?.click(), 0);
  });
  // 我的 page: its one button goes back to the home page (not to the settings list)
  $('settings-back')?.addEventListener('click', ev => {
    if (document.body.dataset.settingsPage !== 'account') return;
    ev.stopImmediatePropagation(); document.querySelector('.nav-button[data-view=tasks]')?.click();
  }, true);
  $('account-entry')?.addEventListener('click', () => {
    if (document.body.dataset.view !== 'settings') document.querySelector('.nav-button[data-view=settings]')?.click();
    API.openSettingsPage('account');
  });
  window.addEventListener('suisui:account-page', () => { renderAccount(); if (acct()?.token) { loadMe(); syncNow('page'); } });

  if (ACCT_ON && acctForm) {
    renderAccount(); setMode('pw');
    document.querySelectorAll('#acct-tabs [data-acct-tab]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.acctTab === 'reg' ? 'reg' : 'pw')));
    $('acct-switch').addEventListener('click', () => { const to = MODES[mode].switchTo; if (to) setMode(to); });
    $('acct-forgot').addEventListener('click', () => setMode('reset'));
    $('acct-back').addEventListener('click', () => { ticket = ''; setMode('pw'); });
    $('acct-eye').addEventListener('click', () => { const i = $('acct-pw'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('acct-eye').setAttribute('aria-label', show ? '隐藏密码' : '显示密码'); });
    $('acct-send').addEventListener('click', async () => {
      const phone = phoneVal(); if (!/^1[3-9]\d{9}$/.test(phone)) { showErr('请输入正确的 11 位手机号'); $('acct-phone').focus(); return; }
      const btn = $('acct-send'); btn.disabled = true; showErr('');
      const count = n => { clearInterval(sendTimer); let left = n; btn.textContent = `${left} 秒后重发`; sendTimer = setInterval(() => { left--; if (left <= 0) { clearInterval(sendTimer); btn.disabled = false; btn.textContent = '重新获取'; } else btn.textContent = `${left} 秒后重发`; }, 1000); };
      try {
        const r = await acctCall('/api/account/sms', { phone, purpose: MODES[mode].purpose || 'login' });
        if (r.devCode) window.__suisuiDevCode = r.devCode; // local test server only
        count(r.wait || 60); API.showToast('验证码已发送'); $('acct-code').focus();
      } catch (e) {
        if (e.wait) count(e.wait); else { btn.disabled = false; }
        if (e.code === 'exists' && mode === 'reg') { setMode('pw'); showErr('这个手机号已经注册过了，请直接登录'); return; }
        if (e.code === 'no-account' && mode === 'reset') { setMode('reg'); showErr('这个手机号还没注册，收个验证码就能注册'); return; }
        showErr(e.message);
      }
    });
    acctForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const phone = phoneVal(), code = $('acct-code').value.trim(), pw = $('acct-pw').value;
      const need = MODES[mode].show;
      if (need.includes('phone') && !/^1[3-9]\d{9}$/.test(phone)) { showErr('请输入正确的 11 位手机号'); $('acct-phone').focus(); return; }
      if (need.includes('code') && !/^\d{4,8}$/.test(code)) { showErr('请输入短信里的验证码'); $('acct-code').focus(); return; }
      if (need.includes('pw') && pw.length < 6) { showErr(mode === 'pw' ? '请输入密码' : '密码至少 6 位'); $('acct-pw').focus(); return; }
      const btn = $('acct-submit'); btn.disabled = true; showErr('');
      const lid = LIVE && info().owned ? info().lid || licenceBody(info().licence)?.lid || '' : '';
      try {
        let r;
        if (mode === 'code') r = await acctCall('/api/account/code-login', { phone, code, lid });
        else if (mode === 'pw') r = await acctCall('/api/account/password-login', { phone, password: pw, lid });
        else if (mode === 'setpw') r = await acctCall('/api/account/register', { ticket, password: pw, lid });
        else if (mode === 'reg') r = await acctCall('/api/account/register', { phone, code, password: pw, lid });
        else r = await acctCall('/api/account/reset', { phone, code, password: pw, lid });
        if (r.status === 'new') { ticket = r.ticket; $('acct-pw').value = ''; setMode('setpw'); $('acct-pw').focus(); return; }
        ticket = ''; signedIn(r);
      } catch (e) {
        if (e.code === 'ticket') setMode('code');
        // wrong page for this number: take them where it works, keeping what they typed
        if (e.code === 'no-account' && mode !== 'reset') { setMode('reg'); showErr('这个手机号还没注册，收个验证码就能注册'); return; }
        if (e.code === 'exists' && mode === 'reg') { setMode('pw'); showErr('这个手机号已经注册过了，请直接登录'); return; }
        showErr(e.message);
      } finally { btn.disabled = false; }
    });
    $('acct-sync-now').addEventListener('click', () => { syncErr = ''; $('acct-sync-state').textContent = '正在同步…'; syncNow('button').then(() => { if (!syncErr && acct()) API.showToast('已同步'); }); loadMe(); });
    $('acct-devices').addEventListener('click', async ev => {
      const b = ev.target.closest('[data-remove-device]'); if (!b) return;
      b.disabled = true;
      try { await acctCall('/api/account/remove-device', { token: acct().token, id: b.dataset.removeDevice }); API.showToast('那台设备已退出登录'); loadMe(); }
      catch (e) { API.showToast(e.message); b.disabled = false; }
    });
    $('acct-logout').addEventListener('click', async () => {
      const a = acct(); if (!a) return;
      try { await acctCall('/api/account/logout', { token: a.token }); } catch { /* signed out here either way */ }
      signedOut('已退出登录，这台设备上的待办还在');
    });
    $('acct-pw-form').addEventListener('submit', async ev => {
      ev.preventDefault(); showErr('', 'acct-pw-error');
      const old = $('acct-old').value, pw = $('acct-new').value;
      if (pw.length < 6) { showErr('新密码至少 6 位', 'acct-pw-error'); return; }
      try { await acctCall('/api/account/password', { token: acct().token, old, password: pw }); $('acct-pw-form').reset(); $('acct-pw-box').open = false; API.showToast('密码已修改'); }
      catch (e) { showErr(e.message, 'acct-pw-error'); }
    });
    $('acct-del-form').addEventListener('submit', async ev => {
      ev.preventDefault(); showErr('', 'acct-del-error');
      const pw = $('acct-del-pw').value; if (!pw) { showErr('请输入密码确认', 'acct-del-error'); return; }
      try { await acctCall('/api/account/delete', { token: acct().token, password: pw }); $('acct-del-form').reset(); $('acct-del-box').open = false; signedOut('账号已注销，服务器上的数据已删除'); }
      catch (e) { showErr(e.message, 'acct-del-error'); }
    });
  } else renderAccount();
  /* tests and support */
  window.SuiSuiAccount = { syncNow, state: () => ({ on: ACCT_ON, signedIn: !!acct()?.token, lastSync, syncErr, syncing: !!syncing }) };
