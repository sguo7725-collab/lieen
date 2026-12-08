  /* ---------- Lock-screen notification (web): the closest a home-screen web app gets to the lock screen ---------- */
  // Set by the embedded preview build (Claude artifact), where installing, notifications and downloads are unavailable.
  const PREVIEW = !!window.SUISUI_PREVIEW;
  const notifySupported = () => !PREVIEW && !NATIVE && 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let notifyTimer = null, lastNotified = '';
  try { lastNotified = sessionStorage.getItem('suisui-last-notified') || ''; } catch { /* private mode */ }
  function notificationContent() {
    const todo = pending();
    if (!todo.length) return null;
    if (state.settings.lockPrivacy) return { title: `今天还有 ${todo.length} 件待办`, body: '打开碎碎清单查看' };
    const lines = todo.slice(0, 6).map(t => `○ ${t.title}`);
    if (todo.length > 6) lines.push(`…还有 ${todo.length - 6} 件`);
    return { title: `今天还有 ${todo.length} 件待办`, body: lines.join('\n') };
  }
  async function updateLockNotification(force = false) {
    clearTimeout(notifyTimer);
    const pendingCount = pending().length;
    try { if ('setAppBadge' in navigator && state.settings.lockNotify) pendingCount ? await navigator.setAppBadge(pendingCount) : await navigator.clearAppBadge(); } catch { /* badge is optional */ }
    if (!state.settings.lockNotify || !notifySupported() || Notification.permission !== 'granted') return;
    const content = notificationContent();
    const signature = content ? `${content.title}|${content.body}` : '';
    if (!force && signature === lastNotified) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!content) (await registration.getNotifications({ tag: 'suisui-today' })).forEach(n => n.close());
      else await registration.showNotification(content.title, { body: content.body, tag: 'suisui-today', renotify: false, silent: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './' } });
      lastNotified = signature;
      try { sessionStorage.setItem('suisui-last-notified', signature); } catch { /* ignore */ }
    } catch { /* notification refresh is best effort */ }
  }
  function scheduleLockNotification() {
    if (!state.settings.lockNotify) return;
    clearTimeout(notifyTimer);
    // Update while the app is hidden; when visible, wait so the banner does not compete with the user.
    notifyTimer = setTimeout(() => { if (document.visibilityState === 'hidden') updateLockNotification(); }, 400);
  }
  function renderNotifySetting() {
    const toggle = $('notify-toggle'), status = $('notify-status'), test = $('notify-test');
    toggle.checked = !!state.settings.lockNotify;
    let copy;
    if (IOS_APP) { renderIOSLock(); return; }
    if (ANDROID) {
      let allowed = false;
      try { allowed = ANDROID.notificationsAllowed(); } catch { /* ignore */ }
      toggle.disabled = false;
      test.hidden = !(state.settings.lockNotify && !allowed);
      test.lastChild.textContent = '打开通知权限';
      renderAndroidLock();
      status.textContent = !state.settings.lockNotify ? '开启后，锁屏上会常驻“今天的待办”卡片，每件都有“完成”按钮，亮屏直接点。'
        : allowed ? '已开启：锁屏上常驻今天的待办，点“✓”即可完成。若锁屏看不到，请在系统设置里允许碎碎清单在锁屏显示通知。'
        : '还没有通知权限，锁屏卡片无法显示。点下方按钮去开启。';
      return;
    }
    if (!notifySupported()) {
      toggle.disabled = true;
      copy = PREVIEW ? '这是预览页。用 iPhone Safari 打开正式网站并添加到主屏幕后可开启。' : isIOS() && !isStandalone() ? '需要先“添加到主屏幕”，再从桌面图标打开（iOS 16.4 及以上）。' : '当前浏览器不支持网页通知。';
    } else {
      toggle.disabled = false;
      const p = Notification.permission;
      if (p === 'denied') copy = '通知权限已被拒绝。请到系统设置 > 通知 > 碎碎清单 中打开。';
      else if (state.settings.lockNotify && p === 'granted') copy = '已开启。每次离开碎碎清单，锁屏通知会更新为最新的未完成事项；全部完成后自动移除。';
      else copy = '开启后，离开应用时把未完成事项放到锁屏通知里。点通知回到清单（通知里不能直接勾选）。';
    }
    status.textContent = copy;
    test.hidden = !(state.settings.lockNotify && notifySupported() && Notification.permission === 'granted');
  }
  // iPhone app: the lock screen is the Live Activity (and lock-screen widgets); the native side reports its status.
  function iosStatus() { try { return IOS_APP.status || {}; } catch { return {}; } }
  // 1.22 iPad: iPadOS shows no Live Activities on the Lock Screen, so the lock screen is the widgets there.
  const IPAD_LOCK = 'iPad 的锁屏不显示实时活动。长按锁屏点“自定”，或在主屏幕长按空白处，添加“碎碎清单”小组件，就能看到今天的待办。';
  function renderIOSLock() {
    const st = iosStatus();
    $('notify-row').hidden = true; $('notify-status').hidden = true; $('notify-test').hidden = true; $('notify-section').hidden = true; // the iPhone app keeps to-dos on the Lock Screen through the Live Activity instead
    $('ios-lock-settings').hidden = false;
    $('live-toggle').checked = !!st.liveWanted;
    $('live-toggle').disabled = st.liveAllowed === false || !!st.pad;
    $('live-status').textContent = st.pad ? IPAD_LOCK
      : st.liveAllowed === false ? '实时活动在系统里被关闭了：设置 > 碎碎清单 > 实时活动，打开后回来再开。'
      : st.live ? '已开启：锁屏和灵动岛上显示今天的待办，点圆圈直接完成。系统限制每次最多显示 8 小时，打开碎碎清单会自动续上。'
      : st.liveWanted ? '已开启，有待办时会在锁屏显示；全部完成或超过 8 小时后会自动收起，打开应用即恢复。'
      : '开启后，锁屏和灵动岛上显示今天的待办，点圆圈直接完成。';
    const n = st.notifications;
    $('ios-notify-status').textContent = n === 'granted' ? '已允许：到点提醒和计时结束会准时通知你，通知里能直接点“完成”。'
      : n === 'denied' ? '通知被关闭了，到点提醒不会响。点下方按钮去系统设置里打开。' : '设了提醒时间的待办会到点通知你。第一次设置提醒时会请求通知权限。';
    $('ios-notify-button').hidden = n === 'granted';
    $('ios-notify-button').lastChild.textContent = n === 'denied' ? '去系统设置打开通知' : '允许通知';
  }
  /** First run on iPhone: the permissions and the two lock-screen pieces, each ticked off as it is done. */
  function renderIOSSetup() {
    if (!IOS_APP) return;
    const st = iosStatus(), notify = st.notifications === 'granted', liveOff = st.liveAllowed === false, live = !liveOff && !!st.liveWanted;
    $('ios-setup-notify').classList.toggle('done', notify);
    $('ios-setup-notify').querySelector('button').hidden = notify;
    $('ios-setup-notify').querySelector('button').textContent = st.notifications === 'denied' ? '去设置' : '允许';
    $('ios-setup-live').classList.toggle('done', live);
    $('ios-setup-live').hidden = !!st.pad;
    $('ios-setup-live').querySelector('button').hidden = live;
    $('ios-setup-live').querySelector('button').textContent = liveOff ? '去设置' : '打开';
    $('ios-setup-live-copy').textContent = liveOff ? '实时活动在系统里被关掉了：点“去设置”，打开“实时活动”后回来。' : '有待办时，锁屏和灵动岛上显示今天的清单；全部做完会自动收起。';
  }
  function openIOSSetup() { renderIOSSetup(); if (!$('ios-setup').open) $('ios-setup').showModal(); icons($('ios-setup')); }
  let iosSetupAsked = false;
  window.suisuiIOSStatus = () => {
    if (typeof render === 'function') { renderNotifySetting(); renderSettingsSummary(); }
    renderIOSSetup();
    // first launch: ask once, after the native side has said what is allowed
    if (IOS_APP && !state.settings.iosSetupSeen && !iosSetupAsked && !document.querySelector('dialog[open]')) { iosSetupAsked = true; setTimeout(openIOSSetup, 400); }
  };
  function androidPermissions() {
    try { return JSON.parse(ANDROID.permissions()); } catch { return { notifications: false, overlay: false, lockScreenRunning: false, brand: '' }; }
  }
  function renderAndroidLock() {
    if (!ANDROID) return;
    const p = androidPermissions();
    $('android-lock-settings').hidden = false; { const w = $('widget-style-fieldset'); if (w) w.hidden = false; }
    $('lockscreen-toggle').checked = !!state.settings.lockScreen;
    $('lockscreen-status').textContent = !state.settings.lockScreen ? '开启后，熄屏再亮屏会先显示碎碎清单的锁屏：壁纸、时钟和待办，点圆圈完成，上滑进入手机。'
      : p.overlay && p.notifications ? '已开启。熄屏后再亮屏试试；若没出现，点“检查锁屏权限”，按品牌打开“锁屏显示”和“后台弹出界面”。'
      : '还差权限：点“检查锁屏权限”，按提示打开。';
    renderWidgetStep(p);
    renderSystemStep(p);
    renderPhoneStep(p);
    const stats = $('lock-stats');
    stats.hidden = !(state.settings.lockScreen && p.screenOffs > 0);
    if (!stats.hidden) {
      const missed = p.screenOffs - p.shown;
      stats.textContent = `最近 ${p.screenOffs} 次熄屏，碎碎清单锁屏出现了 ${p.shown} 次。` + (missed > 0 ? (p.battery === false ? '有漏掉的：请在“检查锁屏权限”里把「必开」都开好。' : '有漏掉的：请在“检查锁屏权限”里打开「锁屏显示、后台弹出界面」，并在「选开」里锁定后台。') : '');
    }
  }
  /* The home-screen card: Android 8+ launchers can add it with their own 「添加」 dialog (SuiSuiWidget.requestPin);
     launchers that can't get the steps to add it by hand. Shells without the bridge method hide the step. */
  const WIDGET_HAND = '这台手机不让 App 直接添加：回到桌面，在桌面空白处长按，点「小组件」（有的手机叫「窗口小工具」或「服务卡片」），找到碎碎清单，拖到桌面上。';
  function renderWidgetStep(p) {
    const li = $('setup-widget'); if (!li) return;
    li.hidden = p.widget === undefined;
    if (li.hidden) return;
    const btn = li.querySelector('button');
    li.classList.toggle('done', !!p.widget);
    btn.disabled = !!p.widget;
    // 1.33: one button that adds it; only when the phone won't (no dialog / no support) does the row explain how
    if (!pinTried) btn.textContent = p.widget ? '已放好' : '添加到桌面';
    if (p.widget) { btn.textContent = '已放好'; $('setup-widget-copy').textContent = '已经在桌面上了。不想要的话，在桌面上长按卡片移除就行。'; }
  }
  /* 1.25: 「锁屏显示/后台弹出界面」 — on Xiaomi phones the app can read both switches, so the row ticks itself;
     elsewhere it stays a manual step. The 自启动 row shows on brands that have that page. */
  const BRAND_HINT = {
    xiaomi: '在打开的页面里找到「锁屏显示」和「后台弹出界面」，都选「允许」。',
    vivo: '在打开的页面里找到「锁屏显示」和「后台弹出界面」，都打开。',
    oppo: '在打开的页面里打开「锁屏显示」和「悬浮窗/后台弹出」。',
    huawei: '在打开的页面里找到碎碎清单，打开「锁屏显示」和「后台弹窗」。'
  };
  function brandKey(b) {
    b = String(b || '').toLowerCase();
    if (/xiaomi|redmi|poco/.test(b)) return 'xiaomi';
    if (/vivo|iqoo/.test(b)) return 'vivo';
    if (/oppo|realme|oneplus/.test(b)) return 'oppo';
    if (/huawei|honor/.test(b)) return 'huawei';
    return '';
  }
  /* 1.27: on phones that don't let an app read these switches (vivo users turned everything on and the dashed
     circle never filled), the step can be confirmed by hand: after the settings page has been opened once, the
     button becomes 「我已打开」 and a tap ticks it (kept in settings). Readable phones still tick by themselves. */
  const setupOpened = new Set();
  const MANUAL_NOTE = '这一项手机不让 App 检测，打开后回来点「我已打开」。';
  // 锁定后台: no settings page, so the guide explains the gesture for the phone's brand
  const RECENTS_HOW = {
    xiaomi: '打开「最近任务」（从屏幕底部上滑停住），长按碎碎清单的卡片，点「锁」图标，出现小锁就好了。',
    vivo: '打开「最近任务」，把碎碎清单的卡片往下拉一下（或长按卡片点「锁定」），出现小锁就好了。',
    oppo: '打开「最近任务」，点碎碎清单卡片右上角的「⋮」，选「锁定」，出现小锁就好了。',
    huawei: '打开「最近任务」，把碎碎清单的卡片往下拉一下，出现小锁就好了。',
    '': '打开「最近任务」，长按或下拉碎碎清单的卡片，选「锁定」（有的手机叫「保持打开」），出现小锁就好了。'
  };
  /* 1.28: tell the user once when the phone has killed the lock view since we last looked, and offer the guide. */
  function checkLockKilled(p) {
    if (!state.settings.lockScreen || !p.killedAt || p.killedAt <= (state.settings.killSeenAt || 0)) return;
    state.settings.killSeenAt = p.killedAt;
    state.settings.setupConfirmed = { ...(state.settings.setupConfirmed || {}), recents: false };
    save();
    showToast('锁屏刚才被手机清掉过：按提示锁定后台就不会再这样', () => openAndroidSetup(), '去设置', 8000);
  }
  /* 1.31: the guide in two groups, each item with one plain line saying what it does.
     必开 — without these the lock view doesn't appear: 通知, 悬浮窗, 不限制电池, 全屏通知 (Android 14+), and the
            phone maker's 锁屏显示/后台弹出界面. 「一键依次开启」 walks through the ones still off.
     选开 — steadier or handier: 自启动, 锁定后台, the home-screen card.
     Switches the app can read tick by themselves; the maker's switches tick on Xiaomi (read) or after 「我已打开」. */
  const REQ = [['notify', '通知', 'notifications'], ['overlay', '悬浮窗', 'overlay'], ['battery', '不限制电池', 'battery'], ['fullscreen', '全屏通知', 'fullScreen']];
  const BRAND_COPY = {
    xiaomi: '小米手机自己加的两个开关，不打开锁屏会被拦住。在打开的页面「其他权限」里，两项都选「允许」。',
    vivo: 'vivo 手机自己加的两个开关，不打开锁屏会被拦住。在打开的页面里把两项都打开。',
    oppo: 'OPPO/一加/真我 手机自己加的开关，不打开锁屏会被拦住。在打开的页面里打开「锁屏显示」和「悬浮窗/后台弹出」。',
    huawei: '华为/荣耀 手机自己加的开关，不打开锁屏会被拦住。在打开的页面里打开「锁屏显示」和「后台弹窗」。',
    '': '有的手机厂商会多加这两个开关，不打开锁屏会被拦住。打开的页面里有就都打开，没有就点「我已打开」。'
  };
  const confirmed = id => !!(state.settings.setupConfirmed || {})[id];
  // 1.33: a step ticked by hand can be unticked again (tap 「已锁定」/「已开启」 once more)
  const unconfirmStep = id => { state.settings.setupConfirmed = { ...(state.settings.setupConfirmed || {}), [id]: false }; save(); setupOpened.delete(id); renderAndroidLock(); showToast('已取消勾选'); };
  const confirmStep = id => { state.settings.setupConfirmed = { ...(state.settings.setupConfirmed || {}), [id]: true }; save(); renderAndroidLock(); showToast('好的，已记下'); };
  const brandReadable = p => typeof p.miuiLockShow === 'boolean' && typeof p.miuiBgStart === 'boolean';
  const brandOn = p => brandReadable(p) ? p.miuiLockShow && p.miuiBgStart : confirmed('brand');
  const reqList = p => REQ.filter(([k]) => k !== 'fullscreen' || p.needsFullScreenSetting);
  const reqMissing = p => reqList(p).filter(([, , f]) => p[f] === false).map(([k]) => k).concat(brandOn(p) ? [] : ['brand']);
  function setRow(li, done, text, confirmId, undoId) {
    li.classList.toggle('done', !!done);
    const btn = li.querySelector('button');
    btn.textContent = text; btn.disabled = !!done && !confirmId && !undoId; btn.dataset.confirm = confirmId || ''; btn.dataset.unconfirm = undoId || '';
    btn.title = undoId ? '再点一次取消勾选' : '';
  }
  function renderSystemStep(p) {
    const box = $('setup-required'); if (!box) return;
    reqList(p).forEach(([k, , f]) => { const li = $(`req-${k}`); li.hidden = false; setRow(li, p[f] !== false, p[f] === false ? '去开启' : '已开启'); });
    if (!p.needsFullScreenSetting) $('req-fullscreen').hidden = true;
    const key = brandKey(p.brand), li = $('req-brand');
    $('req-brand-copy').textContent = BRAND_COPY[key] || BRAND_COPY[''];
    const on = brandOn(p), canConfirm = !brandReadable(p) && setupOpened.has('brand') && !on;
    const manualOn = on && !brandReadable(p);
    setRow(li, on, on ? '已开启' : canConfirm ? '我已打开' : '去开启', canConfirm ? 'brand' : '', manualOn ? 'brand' : '');
    const left = reqMissing(p).length;
    $('setup-required-copy').textContent = left ? `开了这几项，锁屏才会出现。还差 ${left} 项。` : '都开好了，锁屏可以正常出现了。';
    const walk = box.querySelector('[data-setup=walk]'); walk.hidden = !left; walk.textContent = walkChain ? '继续' : '一键依次开启';
  }
  function renderPhoneStep(p) {
    const key = brandKey(p.brand);
    const auto = $('opt-autostart');
    if (auto) {
      auto.hidden = !key || typeof ANDROID.openAutoStart !== 'function';
      const on = confirmed('autostart'), canConfirm = setupOpened.has('autostart') && !on;
      setRow(auto, on, on ? '已开启' : canConfirm ? '我已打开' : '去开启', canConfirm ? 'autostart' : '', on ? 'autostart' : '');
    }
    const rec = $('opt-recents');
    if (rec) {
      $('opt-recents-copy').textContent = `一键清理后台时，不把碎碎清单一起清掉。${RECENTS_HOW[key] || RECENTS_HOW['']}`;
      const on = confirmed('recents');
      setRow(rec, on, on ? '已锁定' : '我已锁定', on ? '' : 'recents', on ? 'recents' : '');
    }
  }
  function openReq(key) {
    setupOpened.add(key);
    if (key === 'notify') ANDROID.requestNotificationPermission();
    if (key === 'overlay') ANDROID.openOverlaySettings();
    if (key === 'battery') ANDROID.requestBatteryExemption();
    if (key === 'fullscreen') ANDROID.openFullScreenSettings();
    if (key === 'brand') ANDROID.openAppPermissions();
    if (key === 'autostart') ANDROID.openAutoStart();
    setTimeout(() => { if ($('android-setup').open) renderAndroidLock(); }, 800);
  }
  // 「一键依次开启」: open each required item still off, one after another as the user comes back
  let walkChain = null;
  function nextSystemItem() {
    const p = androidPermissions();
    walkChain = walkChain || new Set();
    const next = reqMissing(p).find(k => !walkChain.has(k));
    if (!next) { walkChain = null; renderAndroidLock(); const left = reqMissing(p).length; showToast(left ? '还有没开好的，点对应的「去开启」再试一次' : '必开的都开好了'); return; }
    walkChain.add(next);
    const name = next === 'brand' ? '锁屏显示、后台弹出界面' : REQ.find(([k]) => k === next)[1];
    showToast(`打开「${name}」，然后返回`);
    try { openReq(next); } catch { /* ignore */ }
  }
  function continueSetupChains() { if ($('android-setup').open && walkChain) setTimeout(nextSystemItem, 500); }
  /* 1.25: users tapped 「放到桌面」 and nothing happened — some launchers (MIUI/HyperOS among them) accept the request
     but never show the dialog, or need their own 「桌面快捷方式」 permission. So: if the card isn't on the home screen
     a few seconds later, the row switches to the by-hand steps and says so. */
  let pinTried = false;
  function pinWidget() {
    let ok = false;
    try { ok = !!ANDROID.pinWidget(); } catch { /* old shell */ }
    pinTried = true;
    if (ok) showToast('在弹出的框里点「添加」就好了');
    else { $('setup-widget-copy').textContent = WIDGET_HAND; $('setup-widget').querySelector('button').textContent = '再试一次'; showToast('这台手机要在桌面上手动添加，看下面的说明'); }
    setTimeout(() => {
      if (!$('android-setup').open) return;
      renderAndroidLock();
      if (!androidPermissions().widget) {
        $('setup-widget-copy').textContent = '这台手机不让 App 直接添加：回到桌面，长按空白处，点「小组件」（有的叫「窗口小工具」或「服务卡片」），找到碎碎清单拖到桌面上。';
        $('setup-widget').querySelector('button').textContent = '再试一次';
      }
    }, 4000);
  }
  function openAndroidSetup() { renderAndroidLock(); $('android-setup').showModal(); icons($('android-setup')); $('finish-android-setup').focus(); }
  async function enableLockNotify(on) {
    if (ANDROID) {
      state.settings.lockNotify = on; save(); renderNotifySetting();
      if (on) { try { ANDROID.requestNotificationPermission(); } catch { /* ignore */ } }
      showToast(on ? '已开启锁屏待办卡片' : '已关闭锁屏待办卡片');
      return;
    }
    if (!on) {
      state.settings.lockNotify = false; save();
      try { (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'suisui-today' })).forEach(n => n.close()); await navigator.clearAppBadge?.(); } catch { /* ignore */ }
      renderNotifySetting(); return;
    }
    if (!notifySupported()) { renderNotifySetting(); return; }
    let permission = Notification.permission;
    if (permission === 'default') { try { permission = await Notification.requestPermission(); } catch { permission = 'denied'; } }
    state.settings.lockNotify = permission === 'granted';
    save(); renderNotifySetting();
    if (state.settings.lockNotify) { lastNotified = ''; showToast('已开启锁屏通知，离开应用后生效'); }
    else showToast('没有获得通知权限');
  }

