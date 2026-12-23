(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // Keep the original key so existing users keep their data; the record carries its own schema number.
  const STORE = 'suisui-locktodo-v1';
  // The wallpaper photo lives under its own key: a large photo must never stop the to-dos and settings from saving.
  const PHOTO_KEY = 'suisui-wallpaper-photo';
  const SCHEMA = 2;
  const ARCHIVE_LIMIT = 300;
  const DEFAULT_GROUPS = [{ id: 'work', name: '工作', color: '#2f6fd0', icon: 'briefcase' }, { id: 'life', name: '生活', color: '#13765b', icon: 'leaf' }];
  // Line icons a group can carry on its lock-screen card (same Lucide set as the rest of the app).
  const GROUP_ICONS = ['briefcase', 'leaf', 'house', 'book-open', 'graduation-cap', 'dumbbell', 'heart', 'shopping-bag', 'coffee', 'plane', 'music', 'gamepad-2', 'palette', 'camera', 'wallet', 'sun', 'target', 'sparkles'];
  const GROUP_COLORS = ['#2f6fd0', '#d2566f', '#e0812f', '#13765b', '#7b61c9', '#5f6368'];
  const repeats = { none: '不重复', daily: '每天', weekdays: '工作日', weekly: '每周' };
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  // [fill, soft background, text on dark, soft background on dark]
  // [fill, soft background, text on dark, soft background on dark, fill on dark]
  const palette = {
    ink: ['#1d1d1f', '#efeff1', '#f2f2f4', '#2c2c2e', '#48484c'],
    orange: ['#e05a33', '#fdeee8', '#ff9b78', '#3a2219', '#e05a33'],
    indigo: ['#4c5bd4', '#eceffd', '#a3adff', '#23284a', '#5866de'],
    berry: ['#cf3d66', '#fcebf0', '#ff8fae', '#3d1f29', '#d4456d'],
    green: ['#13765b', '#e9f3ee', '#5cc59c', '#1a362c', '#13765b'],
    lime: ['#d8ff3d', '#2a3310', '#d8ff3d', '#232a0c', '#d8ff3d']
  };
  // Interface styles (1.9): the whole app's look. 荧光 (lime) only exists in 夜光, which is always dark.
  const UI_STYLES = { glass: '玻璃', paper: '纸墨', night: '夜光' };
  const accentOf = s => s.accent === 'lime' && s.uiStyle !== 'night' ? 'ink' : s.accent;
  // Accent ramp behind the deep panels (focus bar, lock tiles), glows on dark and tinted shadows; 950 is darkest.
  const RAMP_STEPS = ['50', '100', '200', '300', '500', '700', '800', '900', '950'];
  const ramps = {
    ink: ['#f8f8fa', '#f2f2f4', '#e5e5ea', '#f5f5f7', '#8e8e93', '#3a3a3c', '#242426', '#151516', '#000000'],
    orange: ['#fff6f2', '#fdeee8', '#ffd3c2', '#ffb59a', '#f07a52', '#d9532f', '#7c2a12', '#4a1a0a', '#2a0f05'],
    indigo: ['#f5f6ff', '#eceffd', '#d3d8ff', '#b9c1ff', '#7682ea', '#4553cc', '#1d2470', '#141a4a', '#0b0e2a'],
    berry: ['#fff4f7', '#fcebf0', '#ffd1de', '#ffb3c8', '#e86d8f', '#c7385f', '#6b1430', '#4a1022', '#2a0912'],
    green: ['#f4fbf7', '#e9f5ee', '#c6eed2', '#7fe0b4', '#30b07f', '#1b6e56', '#0f4d3c', '#0b3a2d', '#08291f'],
    lime: ['#f7ffd6', '#eaffa0', '#e2ff73', '#d8ff3d', '#b8e02a', '#3a3a3c', '#242426', '#151516', '#000000']
  };
  // Settings saved before 1.7 used green/rose/blue; green was simply the old default.
  const OLD_ACCENT = { green: 'ink', rose: 'berry', blue: 'indigo' };
  const darkScheme = matchMedia('(prefers-color-scheme: dark)');
  // One-tap looks; the detailed controls stay under “更多外观设置”.
  const THEMES = {
    ink: { name: '墨黑', cardColor: '#1c1c1e', cardMaterial: 'frosted', cardTransparency: 18, cardText: 'auto' },
    graphite: { name: '石墨', cardColor: '#202326', cardMaterial: 'frosted', cardTransparency: 22, cardText: 'auto' },
    mist: { name: '雾白', cardColor: '#f5f7f3', cardMaterial: 'glass', cardTransparency: 28, cardText: 'auto' },
    lake: { name: '湖蓝', cardColor: '#294c64', cardMaterial: 'frosted', cardTransparency: 18, cardText: 'auto' },
    plum: { name: '梅紫', cardColor: '#563746', cardMaterial: 'frosted', cardTransparency: 18, cardText: 'auto' },
    pine: { name: '松林', cardColor: '#112b24', cardMaterial: 'frosted', cardTransparency: 15, cardText: 'auto' }
  };
  // Built-in wallpaper library (scripts/make-wallpapers.py makes the generated ones). "system" = the phone's own wallpaper (Android app).
  const WALLPAPERS = [
    { id: 'lake', name: '湖畔', src: 'assets/lake.jpg', thumb: 'assets/lake.jpg', pos: '52% 82%' },
    { id: 'mono', name: '黑白', src: 'assets/lake.jpg', thumb: 'assets/lake.jpg', pos: '52% 82%', mono: true },
    ...[['mist', '晨雾'], ['dusk', '暮山'], ['forest', '深林'], ['sea', '海面'], ['night', '月夜'], ['aurora', '极光'], ['dunes', '沙丘'], ['pine', '松绿']]
      .map(([id, name]) => ({ id, name, src: `assets/wallpapers/${id}.jpg`, thumb: `assets/wallpapers/${id}-thumb.jpg`, pos: '50% 60%' }))
  ];
  const wallpaperOf = id => WALLPAPERS.find(w => w.id === id) || WALLPAPERS[0];
  const FONTS = { system: '默认', song: '宋体', kai: '楷体', round: '圆体', kuaile: '快乐体', huangyou: '黄油体', shouxie: '手写体' };
  // Bundled cute fonts load their CSS only when needed (it lists ~280 small font pieces).
  const CUTE = ['kai', 'round', 'kuaile', 'huangyou', 'shouxie'];
  function ensureCuteFonts() { if (document.getElementById('cute-fonts')) return; const l = document.createElement('link'); l.id = 'cute-fonts'; l.rel = 'stylesheet'; l.href = 'fonts-cute.css'; document.head.append(l); }
  const TEXT_SIZES = [['小', .9], ['标准', 1], ['大', 1.12], ['特大', 1.26]];
  const defaults = { widgetStyle: 'card', lockAddGroup: '', setupConfirmed: {}, killSeenAt: 0, exitHintShows: 0, font: 'system', textSize: 1, tipsSeen: false, wallpaperPicked: false, accent: 'ink', palette2: true, uiStyle: 'glass', lang: 'zh', density: 'comfortable', wallpaper: 'lake', photo: '', motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, intensity: 2, cardMaterial: 'frosted', cardColor: '#1c1c1e', cardTransparency: 18, cardText: 'auto', autoArchive: true, lockNotify: false, lockScreen: false, lockPrivacy: false, installDismissed: false, androidSetupSeen: false, lastBackup: 0, backupNudged: 0, firstUse: 0 };
  const examples = () => [
    { id: 'seed-1', title: '把锁屏待办的想法做出来', group: 'work', pinned: true },
    { id: 'seed-2', title: '整理今天的拍摄素材', group: 'work' },
    { id: 'seed-3', title: '给家里打个电话', group: 'life' },
    { id: 'seed-4', title: '出门走走，至少二十分钟', group: 'life', repeat: 'daily' },
    { id: 'seed-5', title: '把下周的选题记下来', group: 'work' },
    { id: 'seed-6', title: '读完床头的那一章', group: 'life' }
  ].map(normalizeTask);
  // First use starts empty. The sample list exists only for automated checks and demos (window.SUISUI_DEMO).
  // Showcase (1.18): the Pro page shows the real app in a theme inside a frame (?showcase=<theme>&view=home|lock|fx).
  // It uses the sample list and never reads or writes the user's saved data.
  const SHOW_Q = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
  const SHOWCASE = SHOW_Q.get('showcase') || '', SHOW_VIEW = SHOW_Q.get('view') || 'home';
  if (SHOWCASE) document.documentElement.classList.add('showcase');
  const DEMO = !!window.SUISUI_DEMO || !!SHOWCASE;
  const LOG_LIMIT = 3000;
  let state = { schema: SCHEMA, rev: 0, tasks: DEMO ? examples() : [], archive: [], groups: structuredClone(DEFAULT_GROUPS), settings: { ...defaults }, day: dayKey(), log: [], timer: null };
  if (SHOWCASE) Object.assign(state.settings, { tipsSeen: true, installDismissed: true, androidSetupSeen: true, iosSetupSeen: true, motion: true, lockScreen: true });
  if (SHOWCASE && new URLSearchParams(location.search).get('lang') === 'en') state.settings.lang = 'en';
  if (SHOWCASE && UI_STYLES[SHOWCASE.replace(/^ui-/, '')]) state.settings.uiStyle = SHOWCASE.replace(/^ui-/, ''); // the free styles get pictured the same way
  let filter = 'all', editing = null, settingsPage = 'index', toastTimer, undoAction = null, storageOK = true, persisted = false, pendingImport = null, installPrompt = null;
  // Tasks whose shatter animation is still playing. Other tasks stay tappable meanwhile.
  const completing = new Set();
  const isBusy = () => completing.size > 0;

  /* ---------- Dates ---------- */
  function dayKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
  function addDays(key, n) { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); }
  function weekday(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getDay(); }
  function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function newId(prefix = 't') { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`; }
  function isDayKey(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); }
  const LOC = () => (state?.settings?.lang === 'en' ? 'en-US' : 'zh-CN');
  function dateLabel(key) {
    const today = dayKey();
    if (key === today) return '今天';
    if (key === addDays(today, 1)) return '明天';
    const [y, m, d] = key.split('-').map(Number);
    if (LOC() === 'en-US') return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(y, m - 1, d));
    return `${m}月${d}日 ${WEEK[weekday(key)]}`;
  }
  /** Is this task on today's list? Undated one-off tasks always are; overdue ones too. */
  function dueToday(t, today = dayKey()) {
    const w = weekday(today);
    if (t.repeat === 'daily') return true;
    if (t.repeat === 'weekdays') return w >= 1 && w <= 5;
    if (t.repeat === 'weekly') return w === (Number.isInteger(t.repeatDay) ? t.repeatDay : w);
    // 1.47: a dated to-do can show up early (lead = days before its date)
    return !t.date || t.date <= today || (t.lead > 0 && addDays(t.date, -t.lead) <= today);
  }
  /** Next day the task appears, for sorting “以后”. */
  function nextDue(t, today = dayKey()) {
    if (t.repeat === 'none') return t.date || today;
    for (let i = 1; i <= 7; i++) { const k = addDays(today, i); if (dueToday(t, k)) return k; }
    return addDays(today, 7);
  }
  function repeatLabel(t) { return t.repeat === 'weekly' ? `每${WEEK[Number.isInteger(t.repeatDay) ? t.repeatDay : 1]}` : repeats[t.repeat]; }

  /* ---------- Validation: one path for stored data, imports and native apps ---------- */
  function normalizeTask(t) {
    if (!t || typeof t.id !== 'string' || !t.id || typeof t.title !== 'string' || !t.title.trim()) return null;
    const repeat = repeats[t.repeat] ? t.repeat : 'none';
    return {
      id: t.id.slice(0, 80), title: t.title.trim().slice(0, 120),
      group: typeof t.group === 'string' && t.group ? t.group.slice(0, 40) : 'work',
      pinned: !!t.pinned, done: !!t.done, completedAt: Number.isFinite(t.completedAt) ? t.completedAt : 0,
      repeat, repeatDay: repeat === 'weekly' && Number.isInteger(t.repeatDay) && t.repeatDay >= 0 && t.repeatDay <= 6 ? t.repeatDay : (repeat === 'weekly' ? weekday(dayKey()) : null),
      date: repeat === 'none' && isDayKey(t.date) ? t.date : '',
      // 1.47: show a dated to-do this many days before its date (0 = on the day)
      lead: repeat === 'none' && isDayKey(t.date) && Number.isInteger(t.lead) && t.lead > 0 ? Math.min(t.lead, 60) : 0,
      // Optional time box in minutes: tasks with one get a start button and a countdown.
      duration: Number.isInteger(t.duration) && t.duration > 0 && t.duration <= 600 ? t.duration : 0,
      focusMs: Number.isFinite(t.focusMs) && t.focusMs > 0 ? Math.min(t.focusMs, 864e5) : 0,
      // Remaining time of a paused or switched-away timer (ms); 0 = start again from the full duration.
      leftMs: Number.isFinite(t.leftMs) && t.leftMs > 0 ? Math.min(t.leftMs, 864e5) : 0,
      // Reminder time on the day the task is due (HH:MM), a note, and a small checklist.
      time: typeof t.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) ? t.time : '',
      // a time reminds with a pop-up (1.47); 响铃 makes it ring with the phone's ringtone.
      ring: !!t.ring && typeof t.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time),
      // 1.23: when the 时长 countdown ends — a quiet pop-up (default) or the phone's ringtone (durRing)
      durRing: !!t.durRing && Number(t.duration) > 0,
      note: typeof t.note === 'string' ? t.note.slice(0, 2000) : '',
      subtasks: (Array.isArray(t.subtasks) ? t.subtasks : []).filter(s => s && typeof s.title === 'string' && s.title.trim()).slice(0, 30)
        .map((s, i) => ({ id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `s${i}`, title: s.title.trim().slice(0, 120), done: !!s.done })),
      createdAt: Number.isFinite(t.createdAt) ? t.createdAt : 0
    };
  }
  /** Completion log: one line per finish, kept after repeating tasks reset, for the weekly/monthly review. */
  function normalizeLog(list) {
    return (Array.isArray(list) ? list : []).filter(e => e && typeof e.id === 'string' && typeof e.title === 'string' && Number.isFinite(e.at) && e.at > 0)
      .map(e => ({ id: e.id.slice(0, 80), title: e.title.slice(0, 120), group: typeof e.group === 'string' ? e.group.slice(0, 40) : 'work', at: e.at, min: Number.isFinite(e.min) && e.min > 0 ? Math.round(e.min) : 0 }))
      .sort((a, b) => a.at - b.at).slice(-LOG_LIMIT);
  }
  function backfillLog(tasks, archive) {
    return normalizeLog([...tasks, ...archive].filter(t => t.done && t.completedAt > 1e12).map(t => ({ id: t.id, title: t.title, group: t.group, at: t.completedAt, min: 0 })));
  }
  function normalizeTimer(t, tasks) {
    if (!t || typeof t.id !== 'string' || !tasks.some(x => x.id === t.id && !x.done)) return null;
    const total = Number(t.total) || 0, endsAt = Number(t.endsAt) || 0, left = Number(t.left) || 0;
    if (total <= 0 || (!endsAt && left <= 0)) return null;
    return { id: t.id, total, endsAt, left: endsAt ? 0 : Math.min(left, total) };
  }
  function normalizeArchived(t) {
    const task = normalizeTask(t);
    return task && { ...task, done: true, archivedAt: Number.isFinite(t.archivedAt) ? t.archivedAt : Date.now() };
  }
  function uniqueTasks(list, normalizer = normalizeTask) {
    const ids = new Set();
    return (Array.isArray(list) ? list : []).map(normalizer).filter(t => t && !ids.has(t.id) && ids.add(t.id));
  }
  function normalizeGroups(list) {
    const ids = new Set();
    const out = (Array.isArray(list) ? list : []).filter(g => g && typeof g.id === 'string' && g.id && typeof g.name === 'string' && g.name.trim() && !ids.has(g.id) && ids.add(g.id))
      .slice(0, 12).map(g => ({ id: g.id.slice(0, 40), name: g.name.trim().slice(0, 12), color: g.id === 'life' && /^#d2566f$/i.test(g.color) ? '#13765b' /* 1.49: 生活 was red, which reads as 逾期/紧急 */ : /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : GROUP_COLORS[ids.size % GROUP_COLORS.length],
        // 1.12: a line icon in front of the group's card title on the lock screen; the two built-in groups get one.
        icon: GROUP_ICONS.includes(g.icon) ? g.icon : g.icon === '' ? '' : ({ work: 'briefcase', life: 'leaf' }[g.id] || '') }));
    return out.length ? out : structuredClone(DEFAULT_GROUPS);
  }
  function groupOf(id) { return state.groups.find(g => g.id === id) || state.groups[0]; }
  function cleanSettings(raw) {
    const s = { ...defaults, ...(raw && typeof raw === 'object' ? raw : {}) };
    if (raw && typeof raw === 'object' && !raw.palette2) {
      // 1.7 palette: the old default green becomes 墨黑 (and so does the old default lock card colour).
      if (OLD_ACCENT[s.accent]) s.accent = OLD_ACCENT[s.accent];
      if (String(s.cardColor).toLowerCase() === '#112b24' && Number(s.cardTransparency) === 15) { s.cardColor = '#1c1c1e'; s.cardTransparency = 18; }
      s.palette2 = true;
    }
    if (!palette[s.accent]) s.accent = defaults.accent;
    if (!UI_STYLES[s.uiStyle]) s.uiStyle = defaults.uiStyle;
    if (!['zh', 'en'].includes(s.lang)) s.lang = defaults.lang;
    if (!['compact', 'comfortable', 'fit'].includes(s.density)) s.density = defaults.density;
    if (!['system', 'custom'].includes(s.wallpaper) && !WALLPAPERS.some(w => w.id === s.wallpaper)) s.wallpaper = 'lake';
    if (typeof s.photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(s.photo)) s.photo = '';
    if (s.wallpaper === 'custom' && !s.photo) s.wallpaper = 'lake';
    s.intensity = Math.min(3, Math.max(1, Number(s.intensity) || 2));
    if (!FONTS[s.font]) s.font = 'system';
    s.textSize = Number.isInteger(s.textSize) && s.textSize >= 0 && s.textSize <= 3 ? s.textSize : 1;
    if (!['frosted', 'glass', 'flat'].includes(s.cardMaterial)) s.cardMaterial = defaults.cardMaterial;
    if (typeof s.cardColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(s.cardColor)) s.cardColor = defaults.cardColor;
    if (!['auto', 'light', 'dark'].includes(s.cardText)) s.cardText = 'auto';
    if (!['card', 'dark', 'light', 'clear'].includes(s.widgetStyle)) s.widgetStyle = 'card';
    s.cardTransparency = Math.min(90, Math.max(0, Number(s.cardTransparency) || 0));
    ['palette2', 'motion', 'autoArchive', 'lockNotify', 'lockScreen', 'lockPrivacy', 'installDismissed', 'androidSetupSeen', 'iosSetupSeen', 'tipsSeen', 'wallpaperPicked', 'remindRing'].forEach(k => { s[k] = !!s[k]; });
    return s;
  }
  function applySaved(saved) {
    if (!saved || !Array.isArray(saved.tasks)) return false;
    state.groups = normalizeGroups(saved.groups);
    state.tasks = uniqueTasks(saved.tasks);
    state.archive = uniqueTasks(saved.archive, normalizeArchived).slice(-ARCHIVE_LIMIT);
    state.settings = cleanSettings(saved.settings);
    // Records from schema 1 have no day marker: treat them as today so nothing is archived on upgrade.
    state.day = isDayKey(saved.day) ? saved.day : dayKey();
    // Every save bumps rev; the Android side refuses a save older than what it has (a stale page in the background).
    state.rev = Number.isFinite(saved.rev) ? saved.rev : 0;
    state.log = Array.isArray(saved.log) ? normalizeLog(saved.log) : backfillLog(state.tasks, state.archive);
    state.timer = normalizeTimer(saved.timer, state.tasks);
    return true;
  }

  // Android app shell (android/): the native side keeps a copy for the lock-screen card and may change it
  // (a "完成" tap on the lock screen). The wallpaper photo stays in localStorage only.
  const ANDROID = SHOWCASE ? null : window.SuiSuiAndroid || null;
  // iPhone app shell (ios/): the same page in a WKWebView with the same bridge, plus native widgets and Live Activity.
  const IOS_APP = SHOWCASE ? null : window.SuiSuiIOS || null;
  // the iPhone app's web view runs under the status bar: styles.css pads the pages that have no home header
  if (IOS_APP) document.documentElement.classList.add('ios-shell');
  /* ICP filing: the website shows its number (…-1) at the bottom of the page; the apps show the App number (…-2A) in 关于. */
  if (ANDROID || IOS_APP) {
    document.documentElement.classList.add('native-shell');
    const icp = document.getElementById('about-icp'); if (icp) icp.textContent = '蜀ICP备2026075835号-2A';
  }
  /* 1.24 平板：App 里或触屏设备上，大屏不放旁边的锁屏手机预览（settings.css 的 html.tablet-ui 规则）。
     电脑网页（鼠标）保留预览。 */
  try { if (ANDROID || IOS_APP || matchMedia('(pointer:coarse)').matches) document.documentElement.classList.add('tablet-ui'); } catch {}
  const NATIVE = ANDROID || IOS_APP;
  let lastNativeRaw = '';
  function readNative() { try { return NATIVE ? NATIVE.load() || '' : ''; } catch { return ''; } }
  let hadSaved = false;
  let savedPhoto = null, photoOK = true, lastContent = null;
  const contentOf = () => JSON.stringify({ ...state, rev: 0, settings: { ...state.settings, photo: '' } });
  try {
    const local = SHOWCASE ? null : JSON.parse(localStorage.getItem(STORE) || 'null');
    let photo = '';
    try { photo = SHOWCASE ? '' : localStorage.getItem(PHOTO_KEY) || local?.settings?.photo || ''; } catch { /* ignore */ }
    const nativeRaw = readNative();
    const native = nativeRaw ? JSON.parse(nativeRaw) : null;
    let bootRecord = null;
    if (native && Array.isArray(native.tasks)) {
      bootRecord = native;
      lastNativeRaw = nativeRaw;
      native.settings = { ...(native.settings || {}), photo };
      hadSaved = applySaved(native);
    } else {
      if (local) local.settings = { ...(local.settings || {}), photo };
      hadSaved = applySaved(local);
      bootRecord = local;
    }
    // What is stored now; the first save only writes (and bumps rev) if loading changed anything (upgrades, new defaults).
    lastContent = hadSaved ? JSON.stringify({ ...bootRecord, rev: 0, settings: { ...bootRecord.settings, photo: '' } }) : null;
    savedPhoto = state.settings.photo;
  } catch { storageOK = false; }
  // On Android the lock screen is the main feature, so it starts switched on.
  if (ANDROID && !hadSaved) { state.settings.lockNotify = true; state.settings.lockScreen = true; }
  // Android 1.1+: the window shows the phone's own wallpaper behind the page, so previews use the real wallpaper.
  let SYSTEM_WALLPAPER = false;
  try { SYSTEM_WALLPAPER = !!ANDROID && !!ANDROID.hasSystemWallpaper(); } catch { SYSTEM_WALLPAPER = false; }
  // Until the user picks one from the library, the Android app uses the phone's own wallpaper.
  if (SYSTEM_WALLPAPER && !state.settings.wallpaperPicked) state.settings.wallpaper = 'system';
  // Pro: while a Pro theme is on, its own wallpaper can stand in for the chosen one (window.SuiSuiPro.wallpaper()).
  const proPaper = () => { try { return window.SuiSuiPro?.wallpaper?.() || null; } catch { return null; } };
  const useSystemWallpaper = () => SYSTEM_WALLPAPER && state.settings.wallpaper === 'system' && !proPaper();
  let LOCK_MODE = false;
  try { LOCK_MODE = !!ANDROID && (ANDROID.isLockMode() || new URLSearchParams(location.search).get('mode') === 'lock'); } catch { LOCK_MODE = false; }
  if (SHOWCASE && SHOW_VIEW === 'lock') LOCK_MODE = true;

  function icon(name, attrs = '') { return `<i data-lucide="${name}" ${attrs}></i>`; }
  function icons(root = document) { window.lucide.createIcons({ root, attrs: { 'aria-hidden': 'true' } }); }
  function esc(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function storageCopy() { return storageOK ? (persisted ? '保存在本机 · 已开启长期保存' : '保存在本机') : '未能保存，请先导出备份'; }
  function save() {
    if (SHOWCASE) return; // a picture of the app, nothing to keep
    state.schema = SCHEMA;
    const content = contentOf();
    if (content === lastContent && savedPhoto === state.settings.photo) { $('storage-status').textContent = storageCopy(); scheduleLockNotification(); return; }
    // Bump the revision only for real changes, so an untouched page never claims to be newer.
    if (content !== lastContent) state.rev = (state.rev || 0) + 1;
    const record = JSON.stringify({ ...state, settings: { ...state.settings, photo: '' } });
    if (NATIVE) {
      let accepted = true;
      try { accepted = NATIVE.save(record) !== false; } catch { /* bridge unavailable */ }
      if (!accepted) {
        // Another screen (lock view, lock-screen card) saved newer data: take it instead of overwriting it.
        syncFromNative(true);
        return;
      }
      lastNativeRaw = record;
    }
    lastContent = content;
    try { localStorage.setItem(STORE, record); storageOK = true; }
    catch { storageOK = false; }
    if (savedPhoto !== state.settings.photo) {
      try { state.settings.photo ? localStorage.setItem(PHOTO_KEY, state.settings.photo) : localStorage.removeItem(PHOTO_KEY); photoOK = true; savedPhoto = state.settings.photo; }
      catch { photoOK = false; }
    }
    $('storage-status').textContent = storageCopy();
    scheduleLockNotification();
    // 1.48: the account sync (pro.js) pushes changes a moment after each save
    try { window.dispatchEvent(new Event('suisui:saved')); } catch { /* ignore */ }
  }
  // Called by the Android shell when the lock-screen card changed the data (or on resume).
  // Take the stored native copy if it changed since this page last read or wrote it.
  function syncFromNative(force = false) {
    if (!NATIVE || (isBusy() && !force)) return false;
    const raw = readNative();
    if (!raw || (raw === lastNativeRaw && !force)) return false;
    try {
      const native = JSON.parse(raw);
      native.settings = { ...(native.settings || {}), photo: state.settings.photo };
      if (!applySaved(native)) return false;
      lastNativeRaw = raw;
      lastContent = contentOf();
      try { localStorage.setItem(STORE, raw); } catch { /* ignore */ }
      if (typeof render === 'function' && document.readyState !== 'loading') { closeEdit(); render(); applySettings(); }
      return true;
    } catch { return false; }
  }
  window.suisuiNativeChanged = () => { syncFromNative(); };

  /* ---------- Lists ---------- */
  function pending() { return state.tasks.filter(t => !t.done && dueToday(t)).sort((a, b) => Number(b.pinned) - Number(a.pinned)); }
  function later() { const today = dayKey(); return state.tasks.filter(t => !t.done && !dueToday(t, today)).sort((a, b) => nextDue(a, today).localeCompare(nextDue(b, today))); }
  function doneList() { return state.tasks.filter(t => t.done).sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0)); }
  /** Lock card order: today's pending (pinned first), then finished items in completion order. */
  function cardTasks() { return [...pending(), ...doneList()]; }

  const isPhone = () => matchMedia('(max-width:760px)').matches;
  // Small entrance motion for views and settings pages (skipped with reduced motion).
  function enter(el, cls) {
    if (!el || !state.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // restarting a running entrance needs a reflow; starting a fresh one does not (that reflow cost a whole frame on phones)
    if (el.classList.contains('view-enter') || el.classList.contains('page-enter') || el.classList.contains('page-back')) { el.classList.remove('view-enter', 'page-enter', 'page-back'); void el.offsetWidth; }
    el.classList.add(cls);
    // Children animate inside the page (rows cascade); only the page's own animation ends the entrance, with a timer as backstop.
    const token = el._enter = {};
    const done = e => { if (e && e.target !== el) return; el.removeEventListener('animationend', done); if (el._enter === token) el.classList.remove(cls); };
    el.addEventListener('animationend', done); setTimeout(done, 1100);
  }
  // Large title collapses into the top bar once it scrolls away (phones).
  window.addEventListener('scroll', () => { document.body.classList.toggle('scrolled', window.scrollY > 72); }, { passive: true });
  function setView(view) {
    if (!['tasks', 'settings', 'review', 'calendar'].includes(view)) view = 'tasks';
    // back to the top first, while layout is clean; scrollY is cached, so checking it costs nothing
    if (isPhone() && window.scrollY) window.scrollTo({ top: 0, behavior: 'instant' });
    closeAdd(); closeSearch();
    document.body.dataset.view = view;
    document.querySelectorAll('.nav-button[data-view]').forEach(b => { b.classList.toggle('selected', b.dataset.view === view); b.setAttribute('aria-pressed', String(b.dataset.view === view)); });
    const settings = view === 'settings';
    const changed = document.body.dataset.shown !== view;
    document.body.dataset.shown = view;
    $('settings-panel').hidden = !settings;
    $('review-panel').hidden = view !== 'review';
    $('calendar-panel').hidden = view !== 'calendar';
    $('tasks-panel').hidden = view !== 'tasks';
    if (changed) enter({ tasks: $('tasks-panel'), settings: $('settings-panel'), review: $('review-panel'), calendar: $('calendar-panel') }[view], 'view-enter');
    if (view === 'review') renderReview();
    if (view === 'calendar') renderCalendar();
    if (settings) openSettingsPage('index', changed);
    else updateWallpaperHole();
  }
  /* Settings: an index of four pages instead of one long scroll. */
  const SETTINGS_TITLES = { index: '设置', look: '外观', lock: '锁屏与隐私', list: '分组与每日整理', data: '数据与备份', language: '语言', account: '我的' };
  function openSettingsPage(page, fresh = false) {
    if (!SETTINGS_TITLES[page]) page = 'index';
    const deeper = page !== 'index' && settingsPage === 'index', back = page === 'index' && settingsPage !== 'index';
    settingsPage = page;
    if (!fresh) $('settings-scroll').scrollTop = 0; // before the pages change, while layout is still clean (a panel that was hidden starts at the top anyway)
    document.body.dataset.settingsPage = page;
    $('settings-index').hidden = page !== 'index';
    document.querySelectorAll('.settings-page').forEach(p => { p.hidden = p.dataset.page !== page; });
    $('settings-title').textContent = SETTINGS_TITLES[page];
    $('settings-back').hidden = page === 'index';
    if (deeper) enter(document.querySelector(`.settings-page[data-page="${page}"]`), 'page-enter');
    if (back) enter($('settings-index'), 'page-back');
    if (page === 'index') renderSettingsSummary();
    if (page === 'lock') renderNotifySetting();
    if (page === 'look') ensureCuteFonts();
    if (page === 'account') window.dispatchEvent(new Event('suisui:account-page'));
    updateWallpaperHole();
    icons($('settings-panel'));
  }
  // Android: leave a transparent hole where the settings preview is, so the real wallpaper shows in it.
  function updateWallpaperHole() {
    const on = useSystemWallpaper() && !LOCK_MODE && document.body.dataset.view === 'settings' && ['look', 'lock'].includes(settingsPage);
    document.documentElement.classList.toggle('wallpaper-hole', on);
  }
  function themeName() {
    const s = state.settings;
    const hit = Object.values(THEMES).find(t => ['cardColor', 'cardMaterial', 'cardTransparency', 'cardText'].every(k => String(t[k]).toLowerCase() === String(s[k]).toLowerCase()));
    return hit ? hit.name : '自定义';
  }
  function renderSettingsSummary() {
    const s = state.settings;
    // Settings home: a live preview of the lock card on the wallpaper, then one line per section with its current value.
    $('sum-look').textContent = (() => { try { return window.SuiSuiPro?.themeLabel?.() || ''; } catch { return ''; } })() || `${UI_STYLES[s.uiStyle]} · ${themeName()}`;
    const photo = proPaper()?.src || (s.wallpaper === 'custom' && s.photo ? s.photo : s.wallpaper === 'system' ? '' : wallpaperOf(s.wallpaper).src);
    const img = $('tile-look-photo');
    if (photo) { if (img.getAttribute('src') !== photo) img.src = photo; img.hidden = false; img.classList.toggle('monochrome', s.wallpaper === 'mono'); } else img.hidden = true;
    const card = $('home-card'), mini = $('mini-card');
    ['--card-bg', '--card-ink', '--card-blur', '--card-check', '--card-on-check'].forEach(k => card.style.setProperty(k, mini.style.getPropertyValue(k) || $('activity').style.getPropertyValue(k)));
    const open = pending();
    $('home-card-count').textContent = $('activity-count').textContent;
    // 1.18: the settings strip is a small glance — plain rows, also when the lock screen groups them (the 外观 preview shows the groups)
    card.classList.remove('grouped');
    $('home-card-rows').outerHTML = `<span id="home-card-rows">${s.lockPrivacy ? `<span>${open.length ? `今天还有 ${open.length} 件待办` : '今天的事都完成了'}</span>` : (open.length ? open.slice(0, 3).map(t => `<span>${esc(t.title)}</span>`).join('') : '<span>今天，留一点空白。</span>')}</span>`;
    const on = IOS_APP ? !!iosStatus().live : ANDROID ? (s.lockScreen || s.lockNotify) : s.lockNotify;
    $('tile-lock-state').textContent = s.lockPrivacy ? '隐藏内容' : on ? '已开启' : '未开启';
    $('tile-lock').classList.toggle('is-on', !!on);
    $('sum-list').innerHTML = `${state.groups.slice(0, 4).map(g => `<span class="dot" style="background:${g.color}"></span>`).join('')}${state.groups.length} 个`;
    $('sum-lang').textContent = s.lang === 'en' ? 'English' : '简体中文';
    renderBackupState();
  }

  /* ---------- Add sheet (phones) / inline form (wider screens) ---------- */
  let addGroupId = '';
  let addNaming = false;
  // finish naming a group made from the add sheet: an empty name just closes the field
  function commitAddGroup(keep) {
    if (!addNaming) return;
    const name = ($('add-group-name')?.value || '').trim().slice(0, 12);
    addNaming = false;
    if (keep && name && state.groups.length < 12) {
      const used = new Set(state.groups.map(g => g.color));
      const group = { id: newId('g'), name, color: GROUP_COLORS.find(c => !used.has(c)) || GROUP_COLORS[state.groups.length % GROUP_COLORS.length] };
      state.groups.push(group); addGroupId = group.id; save(); render(); haptic();
    }
    renderAddChips(); icons($('add-form'));
    $('task-input')?.focus({ preventScroll: true });
  }
  function renderAddChips() {
    if (!state.groups.some(g => g.id === addGroupId)) addGroupId = state.groups[0].id;
    $('task-group').value = addGroupId;
    // 1.22: a group can be made right here, without leaving the add sheet for 设置 > 清单
    const newGroup = state.groups.length >= 12 ? ''
      : addNaming ? `<span class="chip chip-new-group is-editing"><input id="add-group-name" maxlength="12" placeholder="分组名" aria-label="新分组的名字" enterkeyhint="done" autocomplete="off"></span>`
      : `<button type="button" class="chip chip-new-group" data-add-group-new="1">${icon('plus')}新建分组</button>`;
    const typing = $('add-group-name'), typed = typing?.value || '', hadFocus = typing && document.activeElement === typing;
    $('add-group-chips').innerHTML = state.groups.map(g => `<button type="button" class="chip${g.id === addGroupId ? ' active' : ''}" data-add-group="${esc(g.id)}" aria-pressed="${g.id === addGroupId}"><span class="dot" style="background:${g.color}"></span>${esc(g.name)}</button>`).join('') + newGroup;
    const naming = $('add-group-name');
    if (naming) {
      naming.value = typed;
      naming.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commitAddGroup(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); commitAddGroup(false); }
      });
      naming.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('add-group-name')) commitAddGroup(true); }, 0));
      if (hadFocus) naming.focus({ preventScroll: true });
    }
    icons($('add-group-chips'));
    const when = $('task-when').value, repeat = $('task-repeat').value;
    const dateless = repeat === 'daily' || repeat === 'weekdays';
    document.querySelectorAll('[data-add-when]').forEach(b => { const on = b.dataset.addWhen === when; b.classList.toggle('active', on && !dateless); b.setAttribute('aria-pressed', String(on)); b.disabled = dateless; });
    document.querySelectorAll('[data-add-repeat]').forEach(b => { const on = b.dataset.addRepeat === repeat; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $('task-date').hidden = when !== 'pick' || dateless;
    // 1.47 提前显示: only for a one-off on a later day
    const futureDay = chosenDateFor(when) > dayKey() && repeat === 'none', lead = Number($('task-lead').value) || 0;
    $('add-lead-row').hidden = !futureDay;
    document.querySelectorAll('[data-add-lead]').forEach(b => { const on = Number(b.dataset.addLead) === lead; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    durationChips('add', Number($('task-duration').value) || 0, $('task-duration-custom'));
    const time = $('task-time').value, presetTime = ['', '09:00', '12:00', '18:00', '21:00'].includes(time);
    const customTime = addManual.customTime || !presetTime;
    document.querySelectorAll('[data-add-time]').forEach(b => { const on = b.dataset.addTime === 'custom' ? customTime : !customTime && b.dataset.addTime === time; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $('task-time-custom').hidden = !customTime;
    const ring = $('task-ring').value === '1';
    $('add-ring-row').hidden = !time;
    document.querySelectorAll('[data-add-ring]').forEach(b => { const on = (b.dataset.addRing === '1') === ring; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    if (customTime && time && document.activeElement !== $('task-time-custom')) $('task-time-custom').value = time;
    syncPickers();
    renderAddToolbar();
    markAddDefaults();
  }
  function chosenDateFor(when) { return when === 'tomorrow' ? addDays(dayKey(), 1) : when === 'pick' && isDayKey($('task-date').value) ? $('task-date').value : ''; }
  // One compact toolbar instead of five rows of options: each tool shows its current value and opens its own row.
  let addPanel = '', editPanel = '';
  const durLabel = m => m ? durationText(m) : '';
  const repeatText = (repeat, day) => repeat === 'weekly' ? `每${WEEK[Number.isInteger(day) ? day : 1]}` : repeat !== 'none' ? repeats[repeat] : '';
  // 1.18: one row of value pills; tapping a pill opens only its options (most of the time you just type and send).
  function renderAddToolbar() {
    const form = $('add-form'); if (!form) return;
    const when = $('task-when').value, repeat = $('task-repeat').value, time = $('task-time').value, minutes = Number($('task-duration').value) || 0, g = groupOf(addGroupId), today = dayKey();
    const dateless = repeat === 'daily' || repeat === 'weekdays', picked = $('task-date').value;
    const put = (name, text, set) => { const el = $(`ap-${name}`); if (!el) return; el.textContent = text; el.parentElement.classList.toggle('is-set', !!set); };
    const leadTxt = !dateless && chosenDateFor(when) > today && Number($('task-lead').value) > 0 ? ` · 提前${Number($('task-lead').value)}天` : '';
    put('when', (dateless ? '按重复' : when === 'tomorrow' ? '明天' : when === 'pick' && picked ? (picked === today ? '今天' : picked === addDays(today, 1) ? '明天' : dateLabel(picked)) : '今天') + leadTxt, !dateless && when !== 'today');
    put('time', time ? `${time}${$('task-ring').value === '1' ? ' · 响铃' : ''}` : '时间', !!time);
    put('repeat', repeatText(repeat, weekday(today)) || '重复', repeat !== 'none');
    put('duration', durLabel(minutes) || '时长', minutes > 0);
    const gp = $('ap-group'); if (gp) { gp.innerHTML = `<span class="dot" style="background:${g.color}"></span>${esc(g.name)}`; gp.parentElement.classList.toggle('is-set', state.groups.length > 1 && g.id !== state.groups[0].id); }
    form.dataset.open = addPanel;
    document.querySelectorAll('[data-add-panel]').forEach(b => { const on = b.dataset.addPanel === addPanel; b.setAttribute('aria-expanded', String(on)); b.classList.toggle('open', on); });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add-panel]'); if (!b) return;
    addPanel = addPanel === b.dataset.addPanel ? '' : b.dataset.addPanel; renderAddToolbar();
  });
  // The edit sheet lists one line per setting (icon, name, value); tapping a line opens its options under it.
  function renderEditSummary() {
    const form = $('edit-form'); if (!form) return;
    const repeat = form.elements.repeat.value || 'none', today = dayKey(), date = $('edit-date').value, time = $('edit-time').value;
    const minutes = Number(form.elements.duration.value) || 0, g = groupOf(form.elements.group.value);
    const task = state.tasks.find(t => t.id === editing);
    const day = repeat === 'weekly' ? (task?.repeat === 'weekly' && Number.isInteger(task.repeatDay) ? task.repeatDay : weekday(date || today)) : null;
    const put = (name, text, on) => { const el = $(`fv-${name}`); el.textContent = text; el.classList.toggle('is-set', !!on); };
    const eLead = repeat === 'none' && date > today ? Number(form.elements.lead?.value) || 0 : 0;
    put('when', (repeat === 'daily' || repeat === 'weekdays' ? '按重复出现' : !date || date === today ? '今天' : date === addDays(today, 1) ? '明天' : dateLabel(date)) + (eLead ? ` · 提前${eLead}天` : ''), !!date && date !== today);
    put('time', time ? `${time}${form.elements.ring.value === '1' ? ' · 响铃' : ''}` : '不设', !!time);
    put('repeat', repeatText(repeat, day) || '不重复', repeat !== 'none');
    put('duration', minutes > 0 ? `${durLabel(minutes)}${form.elements.durRing?.value === '1' ? ' · 响铃' : ''}` : '不计时', minutes > 0);
    $('fv-group').innerHTML = `<span class="dot" style="background:${g.color}"></span>${esc(g.name)}`;
    document.querySelectorAll('[data-edit-panel]').forEach(b => { const on = b.dataset.editPanel === editPanel; b.closest('.edit-field').classList.toggle('open', on); b.setAttribute('aria-expanded', String(on)); });
  }
  // Duration chips (add and edit): preset minutes, or "自定" with a number field.
  let customDuration = { add: false, edit: false };
  function durationChips(which, minutes, input) {
    const preset = minutes === 0 || DURATIONS.includes(minutes);
    const custom = customDuration[which] || !preset;
    document.querySelectorAll(`[data-${which}-duration]`).forEach(b => {
      const v = b.dataset[`${which}Duration`], on = v === 'custom' ? custom : !custom && Number(v) === minutes;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    });
    input.hidden = !custom;
    if (custom && minutes && document.activeElement !== input) input.value = String(minutes);
    // 1.23: once there is a 时长, choose what happens when it runs out (like 到点 for a time)
    const ringRow = which === 'edit' ? $('edit-durring-chips') : $('add-durring-row'), ringInput = which === 'edit' ? $('edit-durring') : $('task-durring');
    if (ringRow) { ringRow.hidden = !minutes; const r = ringInput.value === '1';
      document.querySelectorAll(`[data-${which}-durring]`).forEach(b => { const on = (b.dataset[`${which}Durring`] === '1') === r; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); }
    if (which === 'edit') renderEditSummary(); else markAddDefaults();
  }
  // In the add sheet the untouched choices stay light; only what you changed turns dark, so a glance shows what you set.
  function markAddDefaults() {
    const defaults = { addWhen: 'today', addTime: '', addRepeat: 'none', addDuration: '0', addGroup: state.groups[0]?.id, addRing: '0', addDurring: '0' };
    document.querySelectorAll('#add-form .chip').forEach(b => {
      const key = Object.keys(defaults).find(k => k in b.dataset);
      // light 「默认」 look only on the default that is actually chosen; a default that is not chosen looks like any other chip
      b.classList.toggle('is-default', !!key && b.dataset[key] === defaults[key] && b.classList.contains('active'));
    });
    revealChosen($('add-form'));
  }
  /** 1.49: each sideways chip row scrolls so its chosen chip is in view (a recognised 15:00 sat off-screen while 不提醒 showed). */
  function revealChosen(root) {
    root?.querySelectorAll('.chip-row').forEach(row => {
      const a = row.querySelector('.chip.active:not(.is-default), .pick-chip.active') || row.querySelector('.chip.active'); if (!a || row.scrollWidth <= row.clientWidth + 2) return;
      const left = a.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft, right = left + a.offsetWidth;
      if (left < row.scrollLeft + 4 || right > row.scrollLeft + row.clientWidth - 4) row.scrollLeft = Math.max(0, left - 12);
    });
  }
  function readCustom(input) { const n = Math.round(Number(input.value)); return Number.isFinite(n) && n >= 1 && n <= 600 ? n : 0; }
  function openAdd() {
    if (document.body.dataset.view !== 'tasks') setView('tasks');
    if (filter !== 'all' && state.groups.some(g => g.id === filter)) addGroupId = filter;
    renderAddChips();
    if (isPhone()) { document.body.classList.add('adding'); $('add-backdrop').hidden = false; }
    else $('add-form').scrollIntoView({ block: 'nearest' });
    $('task-input').focus();
  }
  function closeAdd() {
    if (!document.body.classList.contains('adding')) return false;
    document.body.classList.remove('adding'); $('add-backdrop').hidden = true; $('form-error').textContent = '';
    if (document.activeElement === $('task-input')) $('task-input').blur();
    // opened from the calendar: go back there
    if (document.body.dataset.calReturn) { delete document.body.dataset.calReturn; setView('calendar'); }
    return true;
  }
  // iOS keeps the layout viewport under the keyboard; lift the sheet by the covered height.
  if (window.visualViewport) {
    const lift = () => { const covered = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop); document.documentElement.style.setProperty('--kb', `${Math.round(covered)}px`); };
    visualViewport.addEventListener('resize', lift); visualViewport.addEventListener('scroll', lift);
  }

  /* ---------- Phone chrome ----------
     On phones there is no tab bar: search, review and settings sit in the top bar, the add button floats
     bottom-right, and settings close with “完成”. The same buttons go back to the sidebar on wide screens. */
  const phoneQuery = matchMedia('(max-width: 760px)');
  const chromeHomes = new Map();
  function placeChrome() {
    const moves = [[$('open-search'), $('header-actions')], [$('open-calendar'), $('header-actions')], [$('open-review'), $('header-actions')],
      [document.querySelector('.nav-button[data-view=settings]'), $('header-actions')], [document.querySelector('.nav-button[data-view=tasks]'), document.querySelector('.settings-top')]];
    moves.forEach(([el, phoneHome]) => {
      if (!el || !phoneHome) return;
      if (!chromeHomes.has(el)) { const mark = document.createComment('home'); el.before(mark); chromeHomes.set(el, mark); }
      if (phoneQuery.matches) phoneHome.append(el); else chromeHomes.get(el).after(el);
    });
  }

  /* ---------- Date and time pickers ----------
     The native inputs stay (they open the phone's own wheel/calendar), but they sit invisibly on top of a chip
     that shows the value in words, so the sheet never shows a raw “mm/dd/yyyy” or “--:--” field. */
  const PICKERS = ['task-date', 'task-time-custom', 'edit-date', 'edit-time'];
  function setupPickers() {
    PICKERS.forEach(id => {
      const input = $(id), wrap = document.createElement('span'), label = document.createElement('span');
      wrap.className = 'chip pick-chip'; wrap.dataset.pick = id; label.className = 'pick-label';
      wrap.innerHTML = icon(input.type === 'time' ? 'clock-3' : 'calendar-days');
      input.before(wrap); wrap.append(label, input);
      input.addEventListener('click', () => { try { input.showPicker(); } catch { /* the tap itself opens it on phones */ } });
      ['input', 'change'].forEach(e => input.addEventListener(e, syncPickers));
    });
  }
  function syncPickers() {
    const today = dayKey();
    PICKERS.forEach(id => {
      const input = $(id), wrap = input.parentElement;
      if (!wrap?.classList.contains('pick-chip')) return;
      wrap.hidden = input.hidden;
      wrap.classList.toggle('is-disabled', input.disabled);
      const v = input.value;
      let text, on;
      if (input.type === 'date') {
        // In the edit sheet 今天/明天 have their own chips; this one names any other day.
        const plain = id === 'edit-date' && (!v || v === today || v === addDays(today, 1));
        on = !!v && !plain;
        text = on ? dateLabel(v) : id === 'edit-date' ? '其他日期' : '选日期';
      } else { on = !!v; text = v || '选时间'; }
      wrap.querySelector('.pick-label').textContent = text;
      wrap.classList.toggle('active', on);
    });
    const noTime = !$('edit-time').value, eRing = $('edit-ring').value === '1';
    document.querySelectorAll('[data-edit-time]').forEach(b => { b.classList.toggle('active', noTime); b.setAttribute('aria-pressed', String(noTime)); });
    $('edit-ring-chips').hidden = noTime;
    document.querySelectorAll('[data-edit-ring]').forEach(b => { const on = (b.dataset.editRing === '1') === eRing; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    renderEditSummary();
  }

  /* ---------- Edit sheet ---------- */
  function editChips(task, group, repeat) {
    $('edit-group-chips').innerHTML = state.groups.map(g => `<button type="button" class="chip${g.id === group ? ' active' : ''}" data-edit-group="${esc(g.id)}" aria-pressed="${g.id === group}"><span class="dot" style="background:${g.color}"></span>${esc(g.name)}</button>`).join('');
    document.querySelectorAll('[data-edit-repeat]').forEach(b => { const on = b.dataset.editRepeat === repeat; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    const form = $('edit-form'), dateless = repeat === 'daily' || repeat === 'weekdays', date = $('edit-date').value, today = dayKey();
    form.elements.group.value = group; form.elements.repeat.value = repeat;
    $('edit-date').disabled = dateless;
    document.querySelectorAll('[data-edit-when]').forEach(b => { b.disabled = dateless; const on = !dateless && (b.dataset.editWhen === 'today' ? (!date || date === today) : date === addDays(today, 1)); b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    $('edit-date-field').querySelector('.field-head>span').textContent = repeat === 'weekly' ? '从哪天' : '日期';
    const lead = Number($('edit-lead').value) || 0;
    $('edit-lead-row').hidden = !(repeat === 'none' && date > today);
    document.querySelectorAll('[data-edit-lead]').forEach(b => { const on = Number(b.dataset.editLead) === lead; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    syncPickers();
  }
  function openEdit(id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    editing = id; if (!$('edit-sheet').open) editPanel = '';
    const form = $('edit-form');
    form.dataset.editId = id;
    $('edit-title').value = task.title;
    $('edit-date').value = task.date || '';
    $('edit-lead').value = String(task.lead || 0);
    $('edit-pinned').checked = task.pinned;
    $('edit-delete').dataset.id = id;
    form.elements.duration.value = String(task.duration || 0);
    $('edit-time').value = task.time || '';
    $('edit-ring').value = task.ring ? '1' : '0';
    $('edit-note').value = task.note || '';
    renderSubtasks(task);
    customDuration.edit = false; $('edit-duration-custom').value = ''; $('edit-durring').value = task.durRing ? '1' : '0';
    durationChips('edit', task.duration || 0, $('edit-duration-custom'));
    editChips(task, groupOf(task.group).id, task.repeat);
    if (!$('edit-sheet').open) $('edit-sheet').showModal();
    icons($('edit-sheet'));
    if (!isPhone()) $('edit-title').focus();
  }
  // Subtasks change immediately (ticking one should never need a 保存).
  function renderSubtasks(task) {
    $('edit-subtasks').innerHTML = (task.subtasks || []).map(s => `<div class="subtask${s.done ? ' is-done' : ''}" data-sub="${esc(s.id)}"><button type="button" class="sub-check" data-sub-toggle="${esc(s.id)}" aria-label="${s.done ? '取消完成' : '完成'}：${esc(s.title)}"><span class="check-circle">${s.done ? icon('check') : ''}</span></button><span class="sub-title">${esc(s.title)}</span><button type="button" class="icon-button" data-sub-delete="${esc(s.id)}" aria-label="删除子任务：${esc(s.title)}">${icon('x')}</button></div>`).join('');
    icons($('edit-subtasks'));
  }
  function editingTask() { return state.tasks.find(t => t.id === $('edit-form').dataset.editId); }
  function closeEdit() {
    editing = null;
    if ($('edit-sheet').open) { $('edit-sheet').close(); return true; }
    return false;
  }
  // Android back button: close what is open before leaving the app.
  window.suisuiBack = () => {
    for (const d of document.querySelectorAll('dialog[open]')) { d.close(); return true; }
    if (closeAdd()) return true;
    if (closeSearch()) return true;
    if (document.body.dataset.view === 'settings') { settingsPage !== 'index' ? openSettingsPage('index') : setView('tasks'); return true; }
    if (document.body.dataset.view === 'review' || document.body.dataset.view === 'calendar') { setView('tasks'); return true; }
    return false;
  };
  // iPhone: no system back gesture inside the app, so a swipe from the left edge goes back like the Android back button.
  // The page being left follows the finger; letting go past about a third of the screen goes back.
  (function edgeSwipeBack() {
    const iphone = IOS_APP || (/iPhone|iPad|iPod/.test(navigator.userAgent) && (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true)) || window.SUISUI_EDGE_SWIPE;
    if (!iphone) return;
    const layer = () => {
      const pro = ['pro-pay', 'pro-celebrate', 'pro-jar-sheet', 'pro-sheet'].map(id => document.getElementById(id)).find(el => el && !el.hidden);
      if (pro) return { el: pro.id === 'pro-pay' ? pro.querySelector('.pro-pay-card') : pro };
      const dialog = document.querySelector('dialog[open]'); if (dialog) return { el: dialog };
      if (document.body.classList.contains('adding') || document.body.classList.contains('searching')) return { el: null };
      const view = document.body.dataset.view;
      if (view === 'settings') return { el: document.querySelector('.settings-panel') };
      if (view === 'review') return { el: document.getElementById('review-panel') };
      if (view === 'calendar') return { el: document.getElementById('calendar-panel') };
      return null;
    };
    let start = null;
    const reset = el => { if (!el) return; el.style.transition = ''; el.style.transform = ''; el.style.boxShadow = ''; };
    addEventListener('touchstart', e => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || t.clientX > 22) return;
      const l = layer(); if (!l) return;
      start = { x: t.clientX, y: t.clientY, dx: 0, el: l.el, decided: false };
    }, { passive: true });
    addEventListener('touchmove', e => {
      if (!start) return;
      const t = e.touches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
      if (!start.decided) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; if (Math.abs(dy) > Math.abs(dx)) { start = null; return; } start.decided = true; }
      start.dx = Math.max(0, dx);
      if (start.el) { start.el.style.transition = 'none'; start.el.style.transform = `translateX(${start.dx}px)`; start.el.style.boxShadow = '-12px 0 28px -16px rgba(0,0,0,.35)'; }
    }, { passive: true });
    const end = () => {
      if (!start) return;
      const s = start; start = null;
      const go = s.decided && s.dx > Math.min(120, innerWidth * .3);
      if (!s.el) { if (go) window.suisuiBack?.(); return; }
      if (go) {
        s.el.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; s.el.style.transform = `translateX(${innerWidth}px)`;
        setTimeout(() => { window.suisuiBack?.(); requestAnimationFrame(() => reset(s.el)); }, 190);
        try { navigator.vibrate?.(8); } catch {}
      } else { s.el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; s.el.style.transform = ''; setTimeout(() => reset(s.el), 240); }
    };
    addEventListener('touchend', end, { passive: true });
    addEventListener('touchcancel', end, { passive: true });
  })();
  function showToast(message, undo = null, label = '撤销', ms = 0) {
    clearTimeout(toastTimer);
    undoAction = undo;
    $('toast-message').textContent = message;
    $('undo-button').textContent = label;
    $('undo-button').hidden = !undo;
    $('toast').hidden = false;
    toastTimer = setTimeout(hideToast, ms || (undo ? 8000 : 4500));
  }
  function hideToast() { $('toast').hidden = true; clearTimeout(toastTimer); undoAction = null; }
  function metaFlags(t) {
    const today = dayKey();
    let flags = '';
    if (t.repeat !== 'none') flags += `<span class="meta-flag meta-repeat">${icon('repeat')}${repeatLabel(t)}</span>`;
    if (t.repeat === 'none' && t.date && t.date > today && dueToday(t)) { const n = Math.round((new Date(t.date) - new Date(today)) / 864e5); flags += `<span class="meta-flag meta-soon">${icon('calendar-check')}还有 ${n} 天 · ${dateLabel(t.date)}</span>`; }
    else if (t.repeat === 'none' && t.date && t.date !== today) flags += `<span class="meta-flag${t.date < today ? ' overdue' : ''}">${icon('calendar')}${t.date < today ? '已过期 · ' : ''}${dateLabel(t.date)}</span>`;
    if (t.time) flags += `<span class="meta-flag meta-time${t.ring ? ' is-ring' : ''}" title="${t.ring ? '到点闹钟响铃' : '到点提示音'}">${icon(t.ring ? 'bell-ring' : 'clock')}${t.time}</span>`;
    if (t.subtasks?.length) flags += `<span class="meta-flag">${icon('list-checks')}${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}</span>`;
    if (t.note) flags += `<span class="meta-flag" title="有备注">${icon('sticky-note')}</span>`;
    return flags;
  }
  // Tap the circle to finish; tap the text to edit (group, date, repeat, pin, delete in one sheet).
  function row(t) {
    return `<div class="task-row${completing.has(t.id) ? ' is-completing' : ''}${t.pinned ? ' is-pinned' : ''}" data-task-id="${esc(t.id)}" style="--g:${groupOf(t.group).color}"><button class="check-task" data-action="complete" data-id="${esc(t.id)}" aria-label="完成：${esc(t.title)}"><span class="check-circle"></span></button><button class="task-body" data-action="edit" data-id="${esc(t.id)}" aria-label="编辑：${esc(t.title)}（${esc(groupOf(t.group).name)}）"><span class="task-title">${esc(t.title)}${t.pinned ? `<span class="pin-mark" title="置顶">${icon('pin')}</span>` : ''}</span>${(m => m ? `<span class="task-meta">${m}</span>` : '')(metaFlags(t))}</button>${timerPill(t)}</div>`;
  }
  // First use: no sample tasks, a calm invitation instead (the dots echo the logo).
  const FIRST_RUN = `<div class="first-run"><svg class="first-art" viewBox="0 0 120 120" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => { const a = (-80 + i * 24.3) * Math.PI / 180, t = i / 13; return `<circle cx="${(60 + 44 * Math.cos(a)).toFixed(1)}" cy="${(60 + 44 * Math.sin(a)).toFixed(1)}" r="${(2 + t * 4).toFixed(1)}" opacity="${(.3 + t * .7).toFixed(2)}"/>`; }).join('')}<path d="M44 61l11 11 22-23" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>从第一件小事开始</h2><p>写下今天想做的一件事，<br>它会出现在锁屏上，亮屏就能看到、直接勾掉。</p><button class="primary-button" data-action="first-add">${icon('plus')}添加第一件</button></div>`;
  function renderFilters(todo) {
    const repeating = state.tasks.filter(t => t.repeat !== 'none').length;
    if (filter === 'repeat' && !repeating) filter = 'all';
    if (filter !== 'all' && filter !== 'repeat' && !state.groups.some(g => g.id === filter)) filter = 'all';
    const count = id => todo.filter(t => id === 'all' || groupOf(t.group).id === id).length;
    // "重复" lists every repeating task, including ones that are not due today, so a daily/weekly setting can always be found again.
    $('filter-tabs').innerHTML = `<button data-filter="all">全部 <span id="count-all">${count('all')}</span></button>` +
      state.groups.map(g => `<button data-filter="${esc(g.id)}"><span class="dot" style="background:${g.color}"></span>${esc(g.name)} <span id="count-${esc(g.id)}">${count(g.id)}</span></button>`).join('') +
      (repeating ? `<button data-filter="repeat" class="filter-repeat" title="所有每天、工作日、每周重复的事">${icon('repeat')}重复 <span id="count-repeat">${repeating}</span></button>` : '');
    document.querySelectorAll('[data-filter]').forEach(b => { b.classList.toggle('active', b.dataset.filter === filter); b.setAttribute('aria-pressed', String(b.dataset.filter === filter)); });
  }
  function render() {
    // the lock view (opened every time the screen wakes) only shows the lock card: skip the list, filters and settings
    if (LOCK_MODE) { renderPreview(); renderFocusBar(); icons($('lockscreen') || document); window.dispatchEvent(new Event('suisui:render')); return; }
    const glide = window.SuiSuiMotion?.capture?.();
    const todo = pending(), done = doneList(), upcoming = later();
    const inFilter = t => filter === 'all' || (filter === 'repeat' ? t.repeat !== 'none' : groupOf(t.group).id === filter);
    const visible = todo.filter(inFilter);
    const fmt = new Intl.DateTimeFormat(LOC(), { month: 'long', day: 'numeric', weekday: 'short' });
    $('progress-copy').textContent = `${fmt.format(new Date())} · ${todo.length ? (done.length ? `还有 ${todo.length} 件，完成 ${done.length} 件` : `今天 ${todo.length} 件`) : (done.length ? `${done.length} 件都完成了` : '给今天留一件想做的事')}`;
    const total = todo.length + done.length;
    $('progress-number').textContent = total ? `${done.length}/${total}` : '0';
    $('header-title').textContent = total ? `今天 · ${done.length}/${total}` : '今天';
    $('progress-arc').style.strokeDasharray = `${total ? (done.length / total) * 97.4 : 0} 97.4`;
    // Hero for 纸墨 (big day number) and 夜光 (big count + segments); 玻璃 keeps the title and ring.
    const now = new Date();
    $('hero-day').textContent = String(now.getDate()).padStart(2, '0');
    $('hero-week').textContent = new Intl.DateTimeFormat(LOC(), { weekday: 'long' }).format(now);
    $('hero-sub').textContent = `${new Intl.DateTimeFormat(LOC(), { month: LOC() === 'en-US' ? 'short' : 'numeric' }).format(now).replace(/^(\d+)$/, '$1月')} · ${todo.length ? `还有 ${todo.length} 件` : total ? '都完成了' : '还没有待办'}`;
    $('hero-count').innerHTML = `${done.length}<small>/${total}</small>`;
    const seg = Math.min(total, 16);
    $('today-meter').innerHTML = state.settings.uiStyle === 'night'
      ? Array.from({ length: seg || 1 }, (_, i) => `<i class="${total && i < Math.round(done.length / total * seg) ? 'on' : ''}"></i>`).join('')
      : `<span>${done.length} / ${total}</span><i><b style="width:${total ? Math.round(done.length / total * 100) : 0}%"></b></i><span>${total ? Math.round(done.length / total * 100) : 0}%</span>`;
    renderFilters(todo);
    renderAddChips();
    $('gesture-tips').hidden = !!state.settings.tipsSeen || !todo.length;
    renderCarry(); renderLockNudge();
    if (editing && !state.tasks.some(t => t.id === editing)) closeEdit();
    $('pending-count').textContent = String(visible.length);
    const firstRun = !state.tasks.length && !state.log.length;
    document.querySelector('.list-heading').hidden = firstRun;
    $('filter-tabs').hidden = firstRun;
    $('completed-section').hidden = !done.length;
    $('task-list').innerHTML = visible.length ? visible.map(row).join('') : firstRun ? FIRST_RUN : `<div class="empty-state">${icon(todo.length ? 'list-filter' : 'circle-check')}<span>${filter === 'repeat' ? '今天要做的重复事项都做完了' : todo.length ? '这个分组今天没有待办' : done.length ? `今天的 ${done.length} 件都做完了。明天打开，又是干净的一页。` : '今天从一件小事开始。'}</span></div>`;
    const laterVisible = upcoming.filter(inFilter);
    $('later-section').hidden = !laterVisible.length;
    $('later-count').textContent = String(laterVisible.length);
    $('later-list').innerHTML = laterVisible.map(row).join('');
    $('done-count').textContent = String(done.length);
    $('clear-done').hidden = !done.some(t => t.repeat === 'none');
    $('completed-list').innerHTML = done.map(t => `<div class="done-row" data-completed-id="${esc(t.id)}">${icon('circle-check')}<s class="done-text completed-title">${esc(t.title)}</s>${t.repeat !== 'none' ? `<span class="done-flag" title="下次该做时自动重新出现">${icon('repeat')}${repeatLabel(t)}</span>` : ''}<button class="icon-button" data-action="restore" data-id="${esc(t.id)}" aria-label="恢复：${esc(t.title)}" title="恢复待办">${icon('rotate-ccw')}</button><button class="icon-button" data-action="delete" data-id="${esc(t.id)}" aria-label="删除：${esc(t.title)}" title="删除">${icon('trash-2')}</button></div>`).join('');
    renderArchive();
    renderGroupSettings();
    renderPreview();
    if (settingsPage === 'index') renderSettingsSummary();
    if (document.body.dataset.view === 'review') renderReview();
    if (document.body.dataset.view === 'calendar') renderCalendar();
    if (document.body.classList.contains('searching')) renderSearch();
    renderFocusBar();
    icons();
    $('storage-status').textContent = storageCopy();
    glide?.();
    window.dispatchEvent(new Event('suisui:render'));
  }
  function renderArchive() {
    const items = [...state.archive].sort((a, b) => b.archivedAt - a.archivedAt);
    $('archive-section').hidden = !items.length;
    $('archive-count').textContent = String(items.length);
    const fmt = new Intl.DateTimeFormat(LOC(), { month: 'numeric', day: 'numeric' });
    $('archive-list').innerHTML = items.slice(0, 60).map(t => `<div class="done-row archive-row" data-archived-id="${esc(t.id)}">${icon('archive')}<s class="done-text">${esc(t.title)}</s><span class="archive-date">${fmt.format(t.completedAt || t.archivedAt)}</span><button class="icon-button" data-action="unarchive" data-id="${esc(t.id)}" aria-label="放回待办：${esc(t.title)}" title="放回待办">${icon('rotate-ccw')}</button></div>`).join('') + (items.length > 60 ? `<p class="archive-more">只显示最近 60 条，导出备份可查看全部 ${items.length} 条。</p>` : '');
  }
  let iconPicking = '', editingGroup = '';
  function renderGroupSettings() {
    const list = $('group-list');
    if (list.contains(document.activeElement) && document.activeElement.matches('input')) return; // don't rebuild while the user is typing a name
    // 1.16: each group is one quiet row (icon, name, how many open, chevron); tapping it opens its editor below:
    // name field, colour (selected = ring), icon grid and delete. One group open at a time.
    const open = id => state.tasks.filter(t => !t.done && groupOf(t.group).id === id).length;
    list.innerHTML = state.groups.map(g => { const on = editingGroup === g.id; return `<div class="group-row${on ? ' is-open' : ''}" data-group-id="${esc(g.id)}"><button type="button" class="group-head" data-group-toggle="${esc(g.id)}" aria-expanded="${on}"><span class="group-icon-btn" style="--g:${g.color}" aria-hidden="true">${g.icon ? icon(g.icon) : '<span class="dot"></span>'}</span><span class="group-head-name">${esc(g.name)}</span><span class="group-head-count">${open(g.id)} 件</span>${icon('chevron-down')}</button><div class="group-editor"><label class="group-field"><span>名称</span><input class="group-name" id="group-name-${esc(g.id)}" value="${esc(g.name)}" maxlength="12" data-group-id="${esc(g.id)}" aria-label="分组名称"></label><div class="group-field"><span>颜色</span><div class="group-colors" role="group" aria-label="${esc(g.name)}的颜色">${GROUP_COLORS.map(c => `<button class="group-color${c === g.color ? ' active' : ''}" style="--c:${c}" data-group-color="${c}" data-group-id="${esc(g.id)}" aria-label="颜色 ${c}" aria-pressed="${c === g.color}"></button>`).join('')}</div></div><div class="group-field"><span>图标</span><div class="group-icons" role="group" aria-label="选择图标"><button type="button" class="group-icon-choice${!g.icon ? ' active' : ''}" data-group-icon="" data-group-id="${esc(g.id)}" aria-label="不用图标">${icon('circle-off')}</button>${GROUP_ICONS.map(n => `<button type="button" class="group-icon-choice${g.icon === n ? ' active' : ''}" data-group-icon="${n}" data-group-id="${esc(g.id)}" aria-label="${n}" style="--g:${g.color}">${icon(n)}</button>`).join('')}</div></div><button type="button" class="group-delete" data-group-delete="${esc(g.id)}" aria-label="删除分组：${esc(g.name)}" title="删除分组">${icon('trash-2')}删除分组</button></div></div>`; }).join('');
    $('add-group').disabled = state.groups.length >= 12;
  }
  // Lock screen (1.11, Android lock view): one frosted card per group, like the user's reference — group emoji, name and
  // done/total on top, open items, subtasks indented under their task, finished items (filled check) at the bottom.
  // A group with nothing today gets no card. Rows are the same .lock-task buttons, so completing and restoring work as before.
  function lockButton(t) {
    return `<button class="lock-task${t.done ? ' is-done' : ''}${completing.has(t.id) ? ' is-completing' : ''}" data-action="${t.done ? 'restore' : 'complete'}" data-id="${esc(t.id)}" aria-label="${t.done ? '恢复' : '完成'}：${esc(t.title)}" aria-pressed="${t.done}"><span class="check-circle">${t.done ? icon('check') : ''}</span><span class="lock-task-label">${t.done ? `<s class="completed-title">${esc(t.title)}</s>` : esc(t.title)}${lockTime(t)}</span>${t.repeat !== 'none' ? `<span class="lock-repeat" title="${repeatLabel(t)}">${icon('repeat')}</span>` : ''}</button>`;
  }
  // 1.24: a set reminder time shows on the lock card too, on a small line under the title like the app's list (open items only)
  const lockTime = t => !t.done && t.time ? `<time class="lock-time">${icon(t.ring ? 'bell-ring' : 'clock')}${esc(t.time)}</time>` : '';
  // 1.41: the lock screen shows only what is still to do — a to-do ticked off there leaves it (the App keeps it under 已完成).
  // The count on each card still reads done/total for the whole day, so the progress stays visible.
  function lockGroups(items) {
    const all = cardTasks();
    return state.groups.map(g => {
      const mine = items.filter(t => groupOf(t.group).id === g.id);
      if (!mine.length) return '';
      const day = all.filter(t => groupOf(t.group).id === g.id);
      const done = day.filter(t => t.done).length;
      const subs = t => t.done || !t.subtasks?.length ? '' : `<div class="lock-subs">${t.subtasks.map(x => `<button class="lock-sub${x.done ? ' is-done' : ''}" data-sub-quick="${esc(t.id)}" data-sub-id="${esc(x.id)}" aria-pressed="${x.done}" aria-label="${x.done ? '取消完成' : '完成'}：${esc(x.title)}"><span class="check-circle">${x.done ? icon('check') : ''}</span><span class="lock-task-label">${esc(x.title)}</span></button>`).join('')}</div>`;
      return `<section class="lock-group" data-lock-group="${esc(g.id)}"><header class="lock-group-head">${g.icon ? `<span class="lock-group-icon" aria-hidden="true">${icon(g.icon)}</span>` : ''}<b>${esc(g.name)}</b><span class="lock-group-count">${done}/${day.length}</span></header>${mine.map(t => lockRow(t, lockButton(t)) + subs(t)).join('')}</section>`;
    }).join('');
  }
  /* 1.35 「全部显示」: on the lock screen, shrink row height, text and gaps step by step until every to-do fits
     without scrolling (down to a floor that stays readable; past it the list scrolls as before). */
  function fitLockList() {
    const act = $('activity'), list = $('activity-list');
    ['--fit'].forEach(v => act.style.removeProperty(v));
    if (!LOCK_MODE || state.settings.density !== 'fit' || !list.clientHeight) return;
    let s = 1;
    act.style.setProperty('--fit', '1');
    for (let i = 0; i < 14 && list.scrollHeight > list.clientHeight + 1 && s > 0.5; i++) { s = Math.max(0.5, s - 0.04); act.style.setProperty('--fit', String(s)); }
  }
  window.addEventListener('resize', () => { if (LOCK_MODE) fitLockList(); });
  // A lock-card row with a duration gets its own start button next to it (buttons cannot nest).
  function lockRow(t, button) { const pill = timerPill(t, 'lock-timer'); return pill ? `<div class="lock-row">${button}${pill}</div>` : button; }
  function renderPreview() {
    const todo = pending(), done = doneList().length;
    const list = $('activity-list'), scrollTop = list.scrollTop;
    const all = cardTasks();
    const items = LOCK_MODE ? all.filter(t => !t.done) : all;
    const fit = state.settings.density === 'fit';
    const max = state.settings.density === 'compact' || fit ? 4 : 3;
    const total = todo.length + done;
    $('activity').classList.toggle('compact', max === 4);
    $('activity').classList.toggle('fit', fit);
    $('activity-count').textContent = `${done}/${total}`;
    $('activity-count').toggleAttribute('data-zero', total === 0); // 1.50: an empty list shows no 0/0
    const hide = LOCK_MODE && state.settings.lockPrivacy;
    $('activity').classList.toggle('is-private', hide);
    list.innerHTML = hide
      ? `<div class="lock-private">${icon('lock-keyhole')}<span>${todo.length ? `今天还有 ${todo.length} 件待办` : '今天的事都完成了'}</span><button class="lock-reveal" id="lock-reveal">解锁查看</button></div>`
      : LOCK_MODE && items.length ? lockGroups(items)
      : LOCK_MODE && done ? `<div class="lock-empty">${icon('circle-check')}<span>今天的事都完成了</span></div>`
      : items.length ? items.map(t => lockRow(t, `<button class="lock-task${t.done ? ' is-done' : ''}${completing.has(t.id) ? ' is-completing' : ''}" data-action="${t.done ? 'restore' : 'complete'}" data-id="${esc(t.id)}" aria-label="${t.done ? '恢复' : '完成'}：${esc(t.title)}" aria-pressed="${t.done}"><span class="check-circle">${t.done ? icon('check') : ''}</span><span class="lock-task-label">${t.done ? `<s class="completed-title">${esc(t.title)}</s>` : esc(t.title)}${lockTime(t)}</span>${t.repeat !== 'none' ? `<span class="lock-repeat" title="${repeatLabel(t)}">${icon('repeat')}</span>` : ''}</button>`)).join('') : `<div class="lock-empty">${icon('circle-check')}<span>今天，留一点空白。</span></div>`;
    list.scrollTop = scrollTop;
    fitLockList();
    $('remaining-label').textContent = todo.length ? `剩余 ${todo.length} 项 · 已完成 ${done} 项` : (done ? `全部完成 · ${done} 项` : '暂无待办');
    $('preview-footer-copy').textContent = `碎碎清单 · ${todo.length} 项待完成`;
    document.querySelectorAll('[data-action="complete"]').forEach(b => { b.disabled = completing.has(b.dataset.id); });
    renderMiniPreview(all, max, todo.length);
  }
  // Read-only copy of the card at the top of Settings, so appearance and privacy changes are visible while adjusting them.
  // On Android the real lock screen is the grouped view, so both settings previews draw the same thing in miniature:
  // the heading line, one small frosted card per group, and the remaining/done line under the cards.
  const miniRow = t => `<div class="mini-row${t.done ? ' is-done' : ''}"><span class="check-circle">${t.done ? icon('check') : ''}</span><span class="mini-row-label">${t.done ? `<s class="completed-title">${esc(t.title)}</s>` : esc(t.title)}${lockTime(t)}</span>${t.repeat !== 'none' ? `<span class="lock-repeat">${icon('repeat')}</span>` : ''}${t.duration && !t.done ? `<span class="mini-timer">${icon('play')}${t.duration}分</span>` : ''}</div>`;
  function miniGroups(items) {
    return state.groups.map(g => {
      const day = items.filter(t => groupOf(t.group).id === g.id), mine = day.filter(t => !t.done);
      if (!mine.length) return '';
      return `<div class="mini-group" data-mini-group="${esc(g.id)}"><div class="mini-group-head">${g.icon ? icon(g.icon) : ''}<b>${esc(g.name)}</b><span>${day.filter(t => t.done).length}/${day.length}</span></div>${mine.map(miniRow).join('')}</div>`;
    }).join('');
  }
  const groupedLock = () => !!ANDROID && !state.settings.lockPrivacy;
  function renderMiniPreview(items, rows, open) {
    $('mini-card').classList.toggle('grouped', groupedLock() && open > 0);
    $('mini-card').classList.toggle('compact', rows === 4);
    $('mini-count').textContent = $('activity-count').textContent;
    $('mini-remaining').textContent = $('remaining-label').textContent;
    $('mini-list').innerHTML = state.settings.lockPrivacy
      ? `<div class="lock-private">${icon('lock-keyhole')}<span>${open ? `今天还有 ${open} 件待办` : '今天的事都完成了'}</span><span class="lock-reveal">解锁查看</span></div>`
      : groupedLock() && open ? miniGroups(items)
      : groupedLock() && items.length ? `<div class="lock-empty">${icon('circle-check')}<span>今天的事都完成了</span></div>`
      : items.length ? items.slice(0, rows).map(miniRow).join('') : `<div class="lock-empty">${icon('circle-check')}<span>今天，留一点空白。</span></div>`;
  }
  // 玻璃 background: the wallpaper shrunk to a few dozen pixels (and a little more colourful), then stretched by CSS.
  // Upscaling a tiny image gives the blur for free, so no live CSS blur filter has to run on every frame.
  let wallFor = '';
  function glassWall(src) {
    if (wallFor === src) return; wallFor = src;
    // the shrunken picture is kept, so the lock view (opened every time the screen wakes) does not redo it
    const key = src.length + ':' + src.slice(-80);
    try { const hit = JSON.parse(localStorage.getItem('suisui-wall-cache') || 'null'); if (hit && hit.key === key) { document.documentElement.style.setProperty('--wall', `url("${hit.url}")`); return; } } catch {}
    const img = new Image();
    img.onload = () => {
      if (wallFor !== src) return;
      try {
        const w = 36, h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h), d = px.data;
        for (let i = 0; i < d.length; i += 4) {
          const g = (d[i] + d[i + 1] + d[i + 2]) / 3;
          for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, g + (d[i + k] - g) * 1.45 + 8));
        }
        ctx.putImageData(px, 0, 0);
        const url = c.toDataURL('image/jpeg', .9);
        document.documentElement.style.setProperty('--wall', `url("${url}")`);
        try { localStorage.setItem('suisui-wall-cache', JSON.stringify({ key, url })); } catch {}
      } catch { document.documentElement.style.setProperty('--wall', `url("${src}")`); }
    };
    img.onerror = () => { if (wallFor === src) document.documentElement.style.setProperty('--wall', `url("${src}")`); };
    img.src = src;
  }
  function applySettings() {
    const s = state.settings, accent = accentOf(s), colors = palette[accent], dark = darkScheme.matches || s.uiStyle === 'night', root = document.documentElement.style;
    document.documentElement.dataset.style = LOCK_MODE ? 'lock' : s.uiStyle;
    document.documentElement.dataset.motion = s.motion ? 'on' : 'off';
    root.setProperty('--on-accent', accent === 'lime' ? '#0a0a0b' : '#ffffff');
    $('swatch-lime').hidden = s.uiStyle !== 'night';
    document.querySelectorAll('[data-ui-style]').forEach(b => { const on = b.dataset.uiStyle === s.uiStyle; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    root.setProperty('--accent', dark ? colors[2] : colors[0]);
    root.setProperty('--accent-fill', dark ? colors[4] : colors[0]);
    ramps[accent].forEach((c, i) => root.setProperty(`--a-${RAMP_STEPS[i]}`, c));
    document.documentElement.dataset.palette = accent;
    root.setProperty('--accent-soft', dark ? colors[3] : colors[1]);
    const paper = proPaper() || (s.wallpaper === 'custom' && s.photo ? { src: s.photo, pos: '50% 50%' } : wallpaperOf(s.wallpaper));
    // 玻璃 lays the (blurred) wallpaper under the whole app; with the phone's own wallpaper the page lets it show through.
    glassWall(paper.src);
    document.documentElement.classList.toggle('glass-hole', s.uiStyle === 'glass' && !LOCK_MODE && useSystemWallpaper());
    ['wallpaper', 'mini-wallpaper'].forEach(id => {
      const img = $(id);
      if (img.getAttribute('src') !== paper.src) img.src = paper.src;
      img.style.objectPosition = paper.pos;
      img.classList.toggle('monochrome', !!paper.mono);
    });
    if (CUTE.includes(s.font)) ensureCuteFonts();
    root.setProperty('--app-font', `var(--font-${s.font})`);
    root.setProperty('--ts', String(TEXT_SIZES[s.textSize][1]));
    document.querySelectorAll('[data-font]').forEach(b => { b.classList.toggle('active', b.dataset.font === s.font); b.setAttribute('aria-pressed', String(b.dataset.font === s.font)); });
    $('text-size').value = s.textSize;
    $('text-size').style.setProperty('--fill', `${s.textSize / 3 * 100}%`);
    $('text-size-value').textContent = TEXT_SIZES[s.textSize][0];
    document.documentElement.classList.toggle('system-wallpaper', useSystemWallpaper());
    updateWallpaperHole();
    $('mini-tag-label').textContent = useSystemWallpaper() ? '实时预览 · 手机壁纸' : '实时预览';
    renderWallpaperLibrary();
    document.querySelectorAll('[name="accent"]').forEach(i => { i.checked = i.value === accentOf(s); });
    document.querySelectorAll('[name="lang"]').forEach(i => { i.checked = i.value === s.lang; });
    document.querySelectorAll('[data-density]').forEach(b => { b.classList.toggle('active', b.dataset.density === s.density); b.setAttribute('aria-pressed', String(b.dataset.density === s.density)); });

    document.querySelectorAll('[data-theme-preset]').forEach(b => {
      const t = THEMES[b.dataset.themePreset];
      const on = ['cardColor', 'cardMaterial', 'cardTransparency', 'cardText'].every(k => String(t[k]).toLowerCase() === String(s[k]).toLowerCase());
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    });
    // 自己调 shows the card's own colour, and says so when the card no longer matches a preset
    const custom = !document.querySelector('[data-theme-preset].active');
    $('custom-dot').style.background = s.cardColor;
    $('custom-state').textContent = custom ? `${({ frosted: '磨砂', glass: '玻璃', flat: '平面' })[s.cardMaterial] || ''} · ${s.cardColor.toUpperCase()} · 透明 ${s.cardTransparency}%` : '材质、颜色、透明度、文字';
    $('more-appearance').classList.toggle('is-custom', custom);
    $('motion-toggle').checked = !!s.motion;
    $('intensity').value = s.intensity;
    $('intensity-value').textContent = ['轻柔', '适中', '强烈'][s.intensity - 1];
    $('intensity').disabled = !s.motion;
    $('archive-toggle').checked = !!s.autoArchive;
    $('privacy-toggle').checked = !!s.lockPrivacy;
    renderNotifySetting();
    applyCardAppearance();
    renderPreview();
    if (settingsPage === 'index') renderSettingsSummary();
    icons();
    window.dispatchEvent(new Event('suisui:settings'));
  }
  function renderWallpaperLibrary() {
    const s = state.settings, list = $('wallpaper-library');
    const tile = (id, name, inner, extra = '') => `<button class="wallpaper-choice${extra}${s.wallpaper === id ? ' active' : ''}" data-wallpaper="${id}" aria-pressed="${s.wallpaper === id}" aria-label="${name}壁纸">${inner}<span>${name}</span></button>`;
    list.innerHTML = (SYSTEM_WALLPAPER ? tile('system', '手机壁纸', `<i data-lucide="smartphone"></i>`, ' system') : '') +
      (s.photo ? tile('custom', '我的照片', `<img src="${esc(s.photo)}" alt="" decoding="async">`) : '') +
      WALLPAPERS.map(w => tile(w.id, w.name, `<img src="${w.thumb}" alt="" decoding="async" style="object-position:${w.pos}">`, w.mono ? ' mono' : '')).join('');
    $('wallpaper-legend').textContent = SYSTEM_WALLPAPER ? '锁屏壁纸' : '预览壁纸';
    $('wallpaper-note').textContent = SYSTEM_WALLPAPER ? '默认用手机自己的壁纸，也可以单独换一张。' : '网页读不到手机壁纸，这里只影响预览。';
  }
  function applyCardAppearance() {
    const s = state.settings;
    const rgb = [1, 3, 5].map(i => parseInt(s.cardColor.slice(i, i + 2), 16));
    // Materials differ in more than blur: glass lets more through and adds a sheen and a light rim,
    // frosted blurs heavily, flat is a solid colour (transparency still applies, scaled per material).
    const MATERIAL = { frosted: { blur: '26px', sat: '1.25', see: .8 }, glass: { blur: '4px', sat: '1.8', see: .55 }, flat: { blur: '0px', sat: '1', see: 1 } };
    // Color-based automatic contrast; the explicit text option covers unusual wallpapers.
    const luminance = values => values.reduce((sum, v, i) => sum + (v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i], 0);
    const lum = luminance(rgb);
    const contrast = ink => (Math.max(ink, lum) + .05) / (Math.min(ink, lum) + .05);
    const light = s.cardText === 'light' || (s.cardText === 'auto' && contrast(luminance([244, 251, 247])) >= contrast(luminance([24, 43, 34])));
    for (const card of [$('activity'), $('mini-card'), ...document.querySelectorAll('.mat-card')]) {
      const m = MATERIAL[card.dataset.mat || s.cardMaterial];
      card.dataset.surface = card.dataset.mat || s.cardMaterial;
      card.style.setProperty('--card-bg', `rgba(${rgb.join(',')},${((1 - s.cardTransparency / 100) * m.see).toFixed(3)})`);
      card.style.setProperty('--card-blur', m.blur);
      card.style.setProperty('--card-saturate', m.sat);
      card.style.setProperty('--card-ink', light ? '#f5f5f7' : '#1d1d1f');
      card.style.setProperty('--card-muted', light ? '#e3e3e8' : '#48484c');
      card.style.setProperty('--card-rule', light ? '#ffffff38' : '#0000002a');
      card.style.setProperty('--card-check', light ? '#ececf0' : '#3a3a3c');
      card.style.setProperty('--card-on-check', light ? '#1d1d1f' : '#f5f5f7');
    }
    $('card-color').value = s.cardColor;
    $('card-color-value').textContent = s.cardColor.toUpperCase();
    $('card-transparency').value = s.cardTransparency;
    $('card-transparency').style.setProperty('--fill', `${s.cardTransparency / 90 * 100}%`);
    $('intensity').style.setProperty('--fill', `${(s.intensity - 1) / 2 * 100}%`);
    $('card-transparency-value').textContent = `${s.cardTransparency}%`;
    $('card-text').value = s.cardText;
    document.querySelectorAll('[data-widget-style]').forEach(b => { b.classList.toggle('active', b.dataset.widgetStyle === s.widgetStyle); b.setAttribute('aria-pressed', String(b.dataset.widgetStyle === s.widgetStyle)); });
    { const d = document.querySelector('.ws-dot[data-ws="card"]'); if (d) d.style.background = s.cardColor; }
    document.querySelectorAll('[data-card-text]').forEach(b => { b.classList.toggle('active', b.dataset.cardText === s.cardText); b.setAttribute('aria-pressed', String(b.dataset.cardText === s.cardText)); });
    const paper = proPaper()?.thumb || (s.wallpaper === 'custom' && s.photo ? s.photo : s.wallpaper === 'system' ? '' : wallpaperOf(s.wallpaper).thumb);
    document.querySelectorAll('.mat-photo').forEach(img => { if (paper) { if (img.getAttribute('src') !== paper) img.src = paper; img.hidden = false; } else img.hidden = true; img.classList.toggle('monochrome', s.wallpaper === 'mono'); });
    document.querySelectorAll('[data-material]').forEach(b => { b.classList.toggle('active', b.dataset.material === s.cardMaterial); b.setAttribute('aria-pressed', String(b.dataset.material === s.cardMaterial)); });
    document.querySelectorAll('[data-card-color]').forEach(b => { b.classList.toggle('active', b.dataset.cardColor.toLowerCase() === s.cardColor.toLowerCase()); b.setAttribute('aria-pressed', String(b.dataset.cardColor.toLowerCase() === s.cardColor.toLowerCase())); });
  }
  /* ---------- 1.49 之前没做完的 ----------
     定了日期却没做完的一次性待办，过了那天会一直挂着「已过期」，越积越多，看着就累。新的一天第一次打开时，
     列表上方出一张小卡：一键挪到今天，或者先收起（今天不再提）。不会删除任何东西。 */
  const CARRY_KEY = 'suisui-carry-day';
  function overdueTasks() { const today = dayKey(); return state.tasks.filter(t => !t.done && t.repeat === 'none' && t.date && t.date < today); }
  function renderCarry() {
    const card = $('carry-card'); if (!card) return;
    let seen = ''; try { seen = localStorage.getItem(CARRY_KEY) || ''; } catch { /* ignore */ }
    const list = LOCK_MODE ? [] : overdueTasks();
    card.hidden = !list.length || seen === dayKey();
    if (!card.hidden) $('carry-title').textContent = `之前有 ${list.length} 件没做完`;
  }
  function hideCarry() { try { localStorage.setItem(CARRY_KEY, dayKey()); } catch { /* ignore */ } renderCarry(); }
  $('carry-move')?.addEventListener('click', () => {
    const list = overdueTasks(), today = dayKey();
    list.forEach(t => { t.date = today; });
    hideCarry(); save(); render();
    showToast(`已把 ${list.length} 件挪到今天`);
  });
  $('carry-hide')?.addEventListener('click', hideCarry);

  /* 1.49 上手第一分钟：App 里写下第一件事后，还没开锁屏的话，列表上方提示「把待办放到锁屏上」（锁屏才是这个 App 的核心）。
     「以后再说」后 7 天内不再提；开了就不再出现。网页版不提示（网页做不到真正的锁屏）。 */
  const NUDGE_KEY = 'suisui-lock-nudge';
  function renderLockNudge() {
    const card = $('lock-nudge'); if (!card) return;
    let later = 0; try { later = Number(localStorage.getItem(NUDGE_KEY)) || 0; } catch { /* ignore */ }
    const app = !!ANDROID || !!IOS_APP;
    const lockOn = ANDROID ? !!state.settings.lockScreen : !!state.settings.iosSetupSeen;
    card.hidden = !app || LOCK_MODE || lockOn || !state.tasks.length || Date.now() - later < 7 * 864e5;
  }
  $('lock-nudge-go')?.addEventListener('click', () => { setView('settings'); openSettingsPage('lock'); });
  $('lock-nudge-hide')?.addEventListener('click', () => { try { localStorage.setItem(NUDGE_KEY, String(Date.now())); } catch { /* ignore */ } renderLockNudge(); });

  /* 1.49: inside the App the home page has no web footer (爱发电 link, filing number, 恢复示例): those belong to the
     website; in the App the filing number is in 设置 → 关于. */
  if (ANDROID || IOS_APP) { document.documentElement.classList.add('in-app'); }
  /* ---------- A new day: reset repeating tasks, archive yesterday's finished items ---------- */
  function rollover({ announce = true } = {}) {
    // A page left open in the background (e.g. the lock view overnight) must not roll over its old copy.
    if (NATIVE && booted) syncFromNative();
    const today = dayKey();
    if (state.day === today || isBusy()) return false;
    const cutoff = startOfToday();
    let reset = 0, archived = 0;
    const keep = [];
    for (const t of state.tasks) {
      if (t.done && t.repeat !== 'none') { t.done = false; t.completedAt = 0; reset++; keep.push(t); }
      else if (t.done && state.settings.autoArchive && (t.completedAt || 0) < cutoff) { state.archive.push({ ...t, archivedAt: Date.now() }); archived++; }
      else keep.push(t);
    }
    state.tasks = keep;
    state.archive = state.archive.slice(-ARCHIVE_LIMIT);
    state.day = today;
    save();
    if (announce && (reset || archived)) {
      render();
      showToast(`新的一天：${[archived && `${archived} 件已完成移入历史`, reset && `${reset} 件重复事项已重置`].filter(Boolean).join('，')}`);
    }
    return true;
  }
  function moveDoneToArchive() {
    const done = state.tasks.filter(t => t.done && t.repeat === 'none');
    if (!done.length) { showToast('重复的事项会在下次该做时自动重置，不需要清理'); return; }
    const before = { tasks: structuredClone(state.tasks), archive: structuredClone(state.archive) };
    const now = Date.now();
    state.archive.push(...done.map(t => ({ ...t, archivedAt: now })));
    state.archive = state.archive.slice(-ARCHIVE_LIMIT);
    state.tasks = state.tasks.filter(t => !done.includes(t));
    save(); render();
    showToast(`已把 ${done.length} 件移入历史`, () => { state.tasks = before.tasks; state.archive = before.archive; save(); render(); });
  }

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

  /* ---------- Backup: export and import (also accepts the native apps' exports) ---------- */
  function backupPayload() {
    const { photo, ...settings } = state.settings;
    return { app: 'suisui', version: SCHEMA, exportedAt: new Date().toISOString(), tasks: state.tasks, archive: state.archive, groups: state.groups, log: state.log, settings };
  }
  async function exportBackup() {
    if (PREVIEW) { showToast('预览页不能下载文件，请在正式网站导出'); return; }
    if (NATIVE) { try { NATIVE.exportBackup(JSON.stringify(backupPayload(), null, 2), `suisui-backup-${dayKey()}.json`); markBackup(); } catch { showToast('导出失败，请重试'); } return; }
    const name = `suisui-backup-${dayKey()}.json`;
    const blob = new Blob([JSON.stringify(backupPayload(), null, 2)], { type: 'application/json' });
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (isIOS() && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: '碎碎清单备份' }); markBackup(); showToast('已生成备份，可存到“文件”'); return; }
    } catch (error) { if (error?.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    markBackup();
    showToast('已导出待办备份');
  }
  // Everything lives on this device only, so keep track of the last backup and nudge (at most weekly) when it gets old.
  const DAY_MS = 864e5;
  function markBackup() { state.settings.lastBackup = Date.now(); save(); renderBackupState(); }
  function renderBackupState() {
    const at = state.settings.lastBackup, el = $('backup-state');
    if (!el) return;
    const days = at ? Math.floor((Date.now() - at) / DAY_MS) : -1;
    el.textContent = days < 0 ? '还没有备份过' : days === 0 ? '今天已备份' : `上次备份：${days} 天前`;
    el.classList.toggle('is-old', days < 0 || days >= 14);
  }
  function backupNudge() {
    const s = state.settings, now = Date.now();
    if (!s.firstUse) { s.firstUse = now; save(); return; }
    const count = state.tasks.length + state.archive.length;
    const since = Math.max(s.lastBackup || 0, s.firstUse);
    if (count < 5 || now - since < 14 * DAY_MS || now - (s.backupNudged || 0) < 7 * DAY_MS) return;
    s.backupNudged = now; save();
    const days = Math.floor((now - since) / DAY_MS);
    setTimeout(() => showToast(s.lastBackup ? `已经 ${days} 天没备份了，待办只存在这台手机上` : '待办只存在这台手机上，建议备份一份', exportBackup, '备份', 10000), 1500);
  }
  function parseBackup(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('这个文件不是有效的 JSON 备份。'); }
    const list = Array.isArray(data) ? data : data?.tasks;
    if (!Array.isArray(list)) throw new Error('没有在文件里找到待办列表。');
    const tasks = uniqueTasks(list);
    const archive = uniqueTasks(data?.archive, normalizeArchived);
    if (!tasks.length && !archive.length) throw new Error('文件里没有可导入的待办。');
    const log = Array.isArray(data?.log) ? normalizeLog(data.log) : backfillLog(tasks, archive);
    return { tasks, archive, log, groups: Array.isArray(data?.groups) ? normalizeGroups(data.groups) : null, settings: data?.settings && typeof data.settings === 'object' ? data.settings : null };
  }
  function openImport(file) {
    $('import-error').textContent = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast('备份文件过大（超过 2MB）'); return; }
    file.text().then(text => {
      // 1.49: our JSON backup, or a list from another App (滴答清单 CSV, a plain text list)
      const json = /^\s*[[{]/.test(text.replace(/^\uFEFF/, ''));
      pendingImport = json ? parseBackup(text) : parseOtherApp(text, file.name);
      const ids = new Set(state.tasks.map(t => t.id));
      const fresh = pendingImport.tasks.filter(t => !ids.has(t.id)).length;
      $('import-summary').textContent = pendingImport.source
        ? `从${pendingImport.source}读到 ${pendingImport.tasks.length} 件没完成的待办${pendingImport.skipped ? `（已完成的 ${pendingImport.skipped} 件不导入）` : ''}。合并会把它们加到现在的清单里；替换会用它们覆盖当前清单。`
        : `备份里有 ${pendingImport.tasks.length} 件待办${pendingImport.archive.length ? `、${pendingImport.archive.length} 条历史` : ''}。合并会加入其中 ${fresh} 件新的事项；替换会用备份覆盖当前清单。`;
      $('import-settings-row').hidden = !pendingImport.settings;
      $('import-settings').checked = false;
      $('import-dialog').showModal();
    }).catch(error => showToast(error.message || '未能读取这个文件'));
  }
  function mergeGroups(incoming) {
    if (!incoming) return;
    const known = new Set(state.groups.map(g => g.id));
    state.groups = [...state.groups, ...incoming.filter(g => !known.has(g.id))].slice(0, 12);
  }
  function applyImport(mode) {
    if (!pendingImport) return;
    const before = structuredClone(state);
    if (mode === 'replace') {
      state.tasks = pendingImport.tasks;
      state.archive = pendingImport.archive.slice(-ARCHIVE_LIMIT);
      if (pendingImport.groups) state.groups = pendingImport.groups;
      state.log = pendingImport.log;
      if (state.timer && !state.tasks.some(t => t.id === state.timer.id)) { state.timer = null; syncNativeTimer(); }
    } else {
      const ids = new Set(state.tasks.map(t => t.id));
      state.tasks.push(...pendingImport.tasks.filter(t => !ids.has(t.id)));
      const archived = new Set(state.archive.map(t => t.id));
      state.archive = [...state.archive, ...pendingImport.archive.filter(t => !archived.has(t.id) && !ids.has(t.id))].slice(-ARCHIVE_LIMIT);
      mergeGroups(pendingImport.groups);
      const seen = new Set(state.log.map(e => `${e.id}@${e.at}`));
      state.log = normalizeLog([...state.log, ...pendingImport.log.filter(e => !seen.has(`${e.id}@${e.at}`))]);
    }
    // Pro stays with this device: a backup (someone else's, or this phone's from before) never brings an unlock,
    // trial or pending order along — those come only from buying or redeeming here.
    if ($('import-settings').checked && pendingImport.settings) state.settings = cleanSettings({ ...pendingImport.settings, photo: state.settings.photo, wallpaper: pendingImport.settings.wallpaper === 'custom' ? state.settings.wallpaper : pendingImport.settings.wallpaper, pro: state.settings.pro });
    pendingImport = null; filter = 'all'; closeEdit();
    $('import-dialog').close();
    save(); render(); applySettings();
    showToast(mode === 'replace' ? '已用备份替换清单' : '已合并备份', () => { state = before; save(); render(); applySettings(); });
  }


  /* 1.37: keep a copy of the list in the phone's 「下载/碎碎清单」 folder (Android 10+), written when the app goes to the
     background and the list changed, at most every few minutes. Deleting the app leaves that file; after reinstalling,
     「导入备份」 brings everything back. */
  let autoHash = '', autoAt = 0;
  function autoBackupNow(force) {
    if (!NATIVE || typeof NATIVE.autoBackup !== 'function' || LOCK_MODE || DEMO) return;
    if (!state.tasks.length && !state.archive.length) return;
    const json = JSON.stringify(backupPayload(), null, 1);
    let h = 0; for (let i = 0; i < json.length; i += 7) h = (h * 31 + json.charCodeAt(i)) | 0;
    const hash = json.length + ':' + h;
    if (hash === autoHash || (!force && Date.now() - autoAt < 3 * 60e3)) return;
    try { if (NATIVE.autoBackup(json)) { autoHash = hash; autoAt = Date.now(); } } catch { /* ignore */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') autoBackupNow(true); });
  window.addEventListener('pagehide', () => autoBackupNow(true));
  setInterval(() => autoBackupNow(false), 5 * 60e3);


  /* 1.39: backups the Android app can read by itself (「下载/碎碎清单」 copies and the in-app safety copy).
     Offered when the app opens with an empty list, and from 设置 →「从自动备份恢复」. */
  function readAutoBackups() {
    if (!ANDROID || typeof NATIVE?.listBackups !== 'function') return [];
    let list = [];
    try { list = JSON.parse(NATIVE.listBackups() || '[]'); } catch { return []; }
    const out = [];
    for (const b of Array.isArray(list) ? list : []) {
      try {
        const data = parseBackup(b.text);
        const count = data.tasks.length, done = data.archive.length;
        if (!count && !done) continue;
        out.push({ name: String(b.name || ''), at: Number(b.at) || 0, count, done, text: b.text });
      } catch { /* not a backup */ }
    }
    // newest first; the same content saved under two names is shown once
    out.sort((a, b) => b.at - a.at);
    const seen = new Set();
    return out.filter(b => { const k = b.count + ':' + b.done + ':' + b.text.length; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  }
  function backupWhen(at) {
    if (!at) return '';
    const d = new Date(at), pad = n => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function openRestore(list, auto) {
    if (!list.length) { showToast('手机里还没有自动备份'); return false; }
    const box = $('restore-list'); box.replaceChildren();
    $('restore-title').textContent = auto ? '待办是空的，要恢复吗？' : '从自动备份恢复';
    $('restore-copy').textContent = auto ? '手机里有之前自动存的待办，点一份就能恢复（可以选合并或替换）。' : '选一份备份，下一步可以选合并或替换。';
    list.forEach(b => {
      const row = document.createElement('button');
      row.type = 'button'; row.className = 'restore-row';
      const t = document.createElement('b'); t.textContent = backupWhen(b.at) || b.name;
      const m = document.createElement('small'); m.textContent = `${b.count} 件待办${b.done ? ` · ${b.done} 条已完成` : ''}`;
      row.append(t, m);
      row.addEventListener('click', () => { $('restore-dialog').close(); openImport(new File([b.text], 'suisui-auto-backup.json', { type: 'application/json' })); });
      box.append(row);
    });
    $('restore-dialog').showModal();
    return true;
  }
  /* ---------- 1.49 从其他 App 导入 ----------
     「导入备份」也认这两种文件，导入时一样可以选合并（默认）：
     - 滴答清单 / TickTick 的备份 CSV（网页版 设置 → 账户 → 生成备份）：只导入没完成的；清单名变成分组（最多 12 个）；
       截止日期、时间、每天/工作日/每周重复、内容（备注）、检查项（子任务）都带过来。
     - 纯文本 .txt：一行一件。行首的 - * • 1. [ ] 会去掉，[x] 已完成的跳过。也可以把别的 App 里复制出来的清单存成 txt。
     Microsoft To Do 停用后（2027 年 6 月 30 日）给出的导出格式还没公布，先用复制粘贴成 txt 的办法。 */
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  const COLS = {
    title: ['title', '标题', '任务名称', '名称'], list: ['list name', '清单名称', '清单', '列表'], content: ['content', '内容', '描述'],
    due: ['due date', '截止日期', '到期日期', '截止时间'], start: ['start date', '开始日期', '开始时间'], status: ['status', '状态'],
    allDay: ['is all day', '是否全天', '全天'], repeat: ['repeat', '重复'], id: ['taskid', '任务id'], parent: ['parentid', '父任务id'],
    checklist: ['is check list', '是否检查列表'],
  };
  /** A date written as 2024-01-05T16:00:00+0000 (TickTick) → local day and HH:MM. */
  function tickDate(v) {
    const s = String(v || '').trim(); if (!s) return null;
    const d = new Date(s.replace(/([+-]\d\d)(\d\d)$/, '$1:$2').replace(' ', 'T'));
    if (isNaN(d)) { const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s); return m ? { day: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, time: '' } : null; }
    return { day: dayKey(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  }
  function tickRepeat(rule) {
    const r = String(rule || '').toUpperCase(); if (!r) return 'none';
    if (/FREQ=DAILY/.test(r) && !/INTERVAL=[2-9]/.test(r)) return 'daily';
    if (/FREQ=WEEKLY/.test(r) && /BYDAY=MO,TU,WE,TH,FR(;|$)/.test(r)) return 'weekdays';
    if (/FREQ=WEEKLY/.test(r) && !/INTERVAL=[2-9]/.test(r)) return 'weekly';
    return 'none';
  }
  function parseTickTick(text) {
    const rows = parseCsv(text.replace(/^\uFEFF/, ''));
    const at = rows.findIndex(r => r.some(c => COLS.title.includes(c.trim().toLowerCase())));
    if (at < 0) return null;
    const head = rows[at].map(c => c.trim().toLowerCase());
    const col = k => head.findIndex(h => COLS[k].includes(h));
    const ix = Object.fromEntries(Object.keys(COLS).map(k => [k, col(k)]));
    const get = (r, k) => ix[k] >= 0 ? String(r[ix[k]] ?? '').trim() : '';
    const items = rows.slice(at + 1).filter(r => get(r, 'title'));
    const groups = state.groups.map(g => ({ ...g })), groupFor = new Map(groups.map(g => [g.name, g.id]));
    const tasks = [], byId = new Map(); let skipped = 0;
    for (const r of items) {
      const status = get(r, 'status');
      if (status && status !== '0' && !/^normal$|^未完成$/i.test(status)) { skipped++; continue; }
      const due = tickDate(get(r, 'due')) || tickDate(get(r, 'start'));
      const allDay = /^(true|1|是)$/i.test(get(r, 'allDay'));
      const repeat = tickRepeat(get(r, 'repeat'));
      let group = state.groups[0]?.id;
      const listName = get(r, 'list').slice(0, 12);
      if (listName) {
        if (!groupFor.has(listName) && groups.length < 12) { const g = { id: newId('g'), name: listName, color: GROUP_COLORS[groups.length % GROUP_COLORS.length] }; groups.push(g); groupFor.set(listName, g.id); }
        group = groupFor.get(listName) || group;
      }
      const t = normalizeTask({ id: newId(), title: get(r, 'title').slice(0, 120), note: get(r, 'content').slice(0, 1000), group, repeat,
        repeatDay: repeat === 'weekly' && due ? weekday(due.day) : undefined,
        date: repeat === 'none' && due ? due.day : '', time: due && !allDay && due.time !== '00:00' ? due.time : '', createdAt: Date.now() });
      if (!t) continue;
      const parent = get(r, 'parent');
      if (parent && byId.has(parent)) { const p = byId.get(parent); p.subtasks = [...(p.subtasks || []), { id: `s${p.subtasks?.length || 0}`, title: t.title, done: false }].slice(0, 30); continue; }
      const id = get(r, 'id'); if (id) byId.set(id, t);
      tasks.push(t);
    }
    return { tasks, archive: [], log: [], groups: normalizeGroups(groups), settings: null, skipped, source: '滴答清单' };
  }
  function parsePlainList(text) {
    let skipped = 0;
    const tasks = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).filter(l => { if (/^[-*•]?\s*\[(x|X|✓)\]/.test(l)) { skipped++; return false; } return true; })
      .map(l => l.replace(/^([-*•·]|\d+[.、)）])\s*/, '').replace(/^\[\s?\]\s*/, '').trim()).filter(Boolean).slice(0, 500)
      .map(title => normalizeTask({ id: newId(), title: title.slice(0, 120), group: state.groups[0]?.id, createdAt: Date.now() })).filter(Boolean);
    return tasks.length ? { tasks, archive: [], log: [], groups: null, settings: null, skipped, source: '文本' } : null;
  }
  /** Anything that is not our JSON backup: TickTick CSV or a plain list. Throws when nothing usable is in it. */
  function parseOtherApp(text, name = '') {
    const r = /\.csv$/i.test(name) || /^\uFEFF?"?(Date|日期)\b|"?(Title|标题)"?\s*,/m.test(text) ? parseTickTick(text) : parsePlainList(text);
    if (!r || !r.tasks.length) throw new Error(r?.skipped ? '文件里的待办都已经完成了，没有要导入的。' : '没有在文件里找到待办。');
    return r;
  }
  /* ---------- Install guidance: the web app only becomes durable and notifiable from the Home Screen ---------- */
  function renderInstallBanner() {
    const show = !PREVIEW && !NATIVE && !state.settings.installDismissed && !isStandalone() && (isIOS() || !!installPrompt);
    $('install-banner').hidden = !show;
    $('install-native').hidden = !installPrompt;
    $('install-howto').hidden = !!installPrompt;
  }

  /** The moment of finishing, the same in every theme: the check fills with a small spring, a thin ring
   *  goes out from it, and a glint runs along the row. Quiet and quick (about 0.45 s), no sound. */
  function finishAccent(source, rect) {
    const layer = $('fragments'), check = source.querySelector('.check-circle');
    const c = check ? check.getBoundingClientRect() : { left: rect.left + 18, top: rect.top + rect.height / 2 - 11, width: 22, height: 22 };
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2, size = Math.max(18, c.width);
    const mark = document.createElement('div'); mark.className = 'fx-check';
    Object.assign(mark.style, { left: `${cx - size / 2}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px` });
    mark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5l3.6 3.6 7.4-8"/></svg>';
    const ring = document.createElement('div'); ring.className = 'fx-ring';
    Object.assign(ring.style, { left: `${cx - size / 2}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px` });
    const glint = document.createElement('div'); glint.className = 'fx-glint';
    Object.assign(glint.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    const sparks = Array.from({ length: 6 }, (_, i) => {
      const d = document.createElement('i'); d.className = 'fx-spark';
      const a = (-70 + i * 28 + Math.random() * 10) * Math.PI / 180, r = size * (1.05 + Math.random() * .45);
      Object.assign(d.style, { left: `${cx}px`, top: `${cy}px`, '--sx': `${Math.cos(a) * r}px`, '--sy': `${Math.sin(a) * r}px`, animationDelay: `${40 + i * 12}ms` });
      return d;
    });
    layer.append(glint, ring, mark, ...sparks);
    setTimeout(() => [glint, ring, mark, ...sparks].forEach(n => n.remove()), 720);
  }
  async function shatter(source) {
    if (!state.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = source.getBoundingClientRect(), isLock = source.classList.contains('lock-task');
    const textNode = source.querySelector(isLock ? 'span:last-child' : '.task-title');
    const textRect = textNode.getBoundingClientRect(), style = getComputedStyle(textNode);
    finishAccent(source, rect);
    // Pro: a chosen completion effect replaces the default text shards.
    const custom = window.SuiSuiPro?.effect?.(source, textNode, rect);
    if (custom) { source.style.visibility = 'hidden'; await custom; return; }
    // The text itself breaks into fine slivers that drift a little up and right, in the glint's order.
    const layer = $('fragments'), slow = (navigator.hardwareConcurrency || 8) <= 4;
    const cols = Math.max(9, Math.min(slow ? 12 : 20, Math.round(textRect.width / 12))), rows = 2;
    const strength = [.7, 1, 1.35][state.settings.intensity - 1];
    const box = { left: Math.min(rect.left + 44, textRect.left - 2), top: textRect.top - 2, width: textRect.width + 4, height: textRect.height + 4 };
    const cw = box.width / cols, ch = box.height / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const p = document.createElement('div');
        p.className = 'shard';
        const skew = (Math.random() - .5) * 30;
        Object.assign(p.style, { left: `${box.left + x * cw}px`, top: `${box.top + y * ch}px`, width: `${cw + .6}px`, height: `${ch + .6}px`, clipPath: `polygon(${18 + skew}% 0,100% 0,${82 + skew}% 100%,0 100%)` });
        const text = document.createElement('span');
        text.className = 'shard-text';
        text.textContent = textNode.textContent;
        Object.assign(text.style, { left: `${textRect.left - box.left - x * cw}px`, top: `${textRect.top - box.top - y * ch}px`, width: `${textRect.width}px`, font: style.font, lineHeight: style.lineHeight, color: style.color, whiteSpace: isLock ? 'nowrap' : 'normal', overflowWrap: 'anywhere' });
        p.append(text); layer.append(p);
        const t = x / (cols - 1), r = Math.random();
        const dx = (14 + t * 46 + r * 26) * strength, dy = (-(10 + r * 26) - (rows - 1 - y) * 8) * strength;
        const delay = 50 + t * 150 + r * 30;
        // Web Animations, not anime.js: anime reads each sliver's computed style when it starts, which made the browser restyle 40 times in one frame
        p.animate([{ transform: 'translate(0,0) rotate(0) scale(1)' }, { transform: `translate(${dx}px,${dy}px) rotate(${(r - .5) * 50}deg) scale(${.55 + r * .2})` }], { duration: 460, delay, easing: 'cubic-bezier(.165,.84,.44,1)', fill: 'both' });
        p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: delay + 80, easing: 'cubic-bezier(.55,.085,.68,.53)', fill: 'both' }).onfinish = () => p.remove();
      }
    }
    source.style.visibility = 'hidden';
    await new Promise(resolve => setTimeout(resolve, 360));
  }
  /** Finish a task: completion time, focus time from its timer, one line in the review log. */
  function markDone(task) {
    if (state.timer?.id === task.id) settleTimer(false);
    task.done = true;
    task.completedAt = Math.max(Date.now(), ...state.tasks.map(t => (t.completedAt || 0) + 1));
    state.log.push({ id: task.id, title: task.title, group: task.group, at: task.completedAt, min: Math.round((task.focusMs || 0) / 60000) });
    if (state.log.length > LOG_LIMIT) state.log = state.log.slice(-LOG_LIMIT);
    task.focusMs = 0;
  }
  function unmarkDone(task) {
    const i = state.log.findLastIndex(e => e.id === task.id && e.at === task.completedAt);
    if (i >= 0) { task.focusMs = state.log[i].min * 60000; state.log.splice(i, 1); }
    task.done = false;
  }
  let tipsUsed = 0;
  async function complete(id, button) {
    if (completing.has(id)) return;
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done) return;
    const source = button.classList.contains('lock-task') ? button : button.closest('.task-row');
    completing.add(id);
    button.disabled = true;
    haptic('done');
    const sourceRect = source.getBoundingClientRect();
    window.dispatchEvent(new CustomEvent('suisui:completing', { detail: { id, rect: sourceRect } }));
    let animationError = false;
    try { await shatter(source); } catch { animationError = true; }
    completing.delete(id);
    if (!state.tasks.includes(task) || task.done) { render(); return; }
    markDone(task);
    // 1.49: the gesture card has done its job once someone has finished a few things — it stops taking the top of the list
    if (!state.settings.tipsSeen && ++tipsUsed >= 3) state.settings.tipsSeen = true;
    if (editing === id) closeEdit();
    save(); render();
    $('completed-section').open = true;
    if (state.settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // the rows below slide up through render(): motion.js measures before and after (FLIP); sliding them here as well moved them twice
      document.querySelectorAll('.done-row, .lock-task.is-done').forEach(el => {
        if ((el.dataset.completedId || el.dataset.id) !== id) return;
        el.classList.add('completion-arrival');
        const target = el.classList.contains('lock-task') ? el : el.querySelector('.done-text');
        // CSS draws the line (styles.css .completion-arrival) and Web Animations fades the text: no anime.js setup in this frame
        setTimeout(() => el.classList.remove('completion-arrival'), 460);
        target.animate([{ opacity: 1 }, { opacity: getComputedStyle(target).opacity }], { duration: 460, easing: 'cubic-bezier(.25,.46,.45,.94)' });
      });
    }
    $('completion-note').textContent = pending().length ? '又完成一件。' : '今天的事，圆满完成。';
    setTimeout(() => { $('completion-note').textContent = ''; }, 2400);
    showToast('已完成一项待办', () => { unmarkDone(task); save(); render(); });
    // the theme's flight and picture start on the next frame, so the list's re-render and the flight don't land in the same one
    const allDone = !pending().length;
    requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('suisui:done', { detail: { id, rect: sourceRect, allDone } })));
    if (!isBusy()) {
      const next = button.classList.contains('lock-task') ? $('activity-list').querySelector('[data-action="complete"]') || $('activity-list').querySelector('button') : $('task-list').querySelector('[data-action="complete"]');
      if (next) next.focus({ preventScroll: true });
    }
    if (animationError) console.warn('Animation unavailable; task completed without animation.');
    requestPersistence();
  }
  async function requestPersistence() {
    try {
      if (!navigator.storage?.persist) return;
      persisted = await navigator.storage.persisted() || await navigator.storage.persist();
      $('storage-status').textContent = storageCopy();
    } catch { /* optional */ }
  }

  /* ---------- Groups ---------- */
  function addGroup() {
    if (state.groups.length >= 12) return;
    const used = new Set(state.groups.map(g => g.color));
    const group = { id: newId('g'), name: `分组 ${state.groups.length + 1}`, color: GROUP_COLORS.find(c => !used.has(c)) || GROUP_COLORS[state.groups.length % GROUP_COLORS.length] };
    editingGroup = group.id;
    state.groups.push(group); save(); render();
    const input = document.querySelector(`.group-name[data-group-id="${group.id}"]`);
    input?.focus(); input?.select();
  }
  function deleteGroup(id) {
    if (state.groups.length <= 1) { showToast('至少保留一个分组'); return; }
    const before = structuredClone({ groups: state.groups, tasks: state.tasks, archive: state.archive });
    const group = state.groups.find(g => g.id === id);
    state.groups = state.groups.filter(g => g.id !== id);
    const fallback = state.groups[0];
    let moved = 0;
    for (const t of [...state.tasks, ...state.archive]) if (t.group === id) { t.group = fallback.id; moved++; }
    if (filter === id) filter = 'all';
    save(); render();
    showToast(`已删除“${group?.name || '分组'}”${moved ? `，${moved} 件移到“${fallback.name}”` : ''}`, () => { Object.assign(state, before); save(); render(); });
  }

  /* ---------- 1.47 日历: tap a day, see and add that day's to-dos; they show up on the day, or a few days early ---------- */
  const cal = { month: '', day: '' };
  const calKey = (y, m, d) => dayKey(new Date(y, m, d));
  // to-dos that belong to a day: one-offs dated that day (today also holds the undated ones), repeats that occur then
  function calTasksOn(key) {
    const today = dayKey();
    return state.tasks.filter(t => t.repeat === 'none' ? (t.date === key || (key === today && !t.date)) : t.repeat !== 'none' && key >= today && dueToday(t, key));
  }
  function calDoneOn(key) {
    const [y, m, d] = key.split('-').map(Number), from = new Date(y, m - 1, d).getTime(), to = from + 864e5;
    return (state.log || []).filter(e => e.at >= from && e.at < to).length;
  }
  function renderCalendar() {
    const today = dayKey();
    if (!cal.day) cal.day = today;
    if (!cal.month) cal.month = cal.day.slice(0, 7);
    const [y, m] = cal.month.split('-').map(Number);
    $('cal-month').textContent = LOC() === 'en-US' ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(new Date(y, m - 1, 1)) : `${y}年${m}月`;
    const planned = state.tasks.filter(t => t.repeat === 'none' && t.date && t.date.startsWith(cal.month) && !t.done).length;
    $('cal-sub').textContent = planned ? `这个月还有 ${planned} 件安排` : '点一天，看看或加上那天要做的事';
    // weeks start on Monday
    const first = new Date(y, m - 1, 1), offset = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = i - offset + 1, key = calKey(y, m - 1, d), inMonth = d >= 1 && d <= days;
      if (i >= 35 && d > days) break;
      const items = state.tasks.filter(t => t.repeat === 'none' && (t.date === key || (key === today && !t.date)));
      const open = items.filter(t => !t.done), dots = open.slice(0, 3).map(t => `<i style="background:${groupOf(t.group).color}"></i>`).join('') + (open.length ? '' : items.length ? '<i class="done"></i>' : '');
      const n = Number(key.slice(8));
      cells.push(`<button type="button" class="cal-cell${inMonth ? '' : ' out'}${key === today ? ' today' : ''}${key === cal.day ? ' selected' : ''}${key < today ? ' past' : ''}" data-cal-day="${key}" role="gridcell" aria-selected="${key === cal.day}" aria-label="${dateLabel(key)}${open.length ? `，${open.length} 件待办` : ''}"><span>${n}</span><b class="cal-dots">${dots}</b></button>`);
    }
    $('cal-grid').innerHTML = cells.join('');
    $('cal-today').hidden = cal.day === today && cal.month === today.slice(0, 7);
    // the chosen day
    const key = cal.day, list = calTasksOn(key), doneLog = key < today ? calDoneOn(key) : 0;
    const [, mm, dd] = key.split('-').map(Number);
    $('cal-day-title').textContent = key === today ? `今天 · ${mm}月${dd}日 ${WEEK[weekday(key)]}` : dateLabel(key);
    $('cal-day-list').innerHTML = list.length ? list.map(t => {
      const early = t.repeat === 'none' && t.date > today && dueToday(t);
      const sub = t.repeat !== 'none' ? `${icon('repeat')}${repeatLabel(t)}` : t.lead > 0 && t.date > today ? `${icon('calendar-check')}${early ? '已经在清单里' : `提前${t.lead}天出现在清单里`}` : '';
      return `<button type="button" class="cal-item${t.done ? ' is-done' : ''}" data-cal-task="${esc(t.id)}"><span class="dot" style="background:${groupOf(t.group).color}"></span><span class="cal-item-title">${t.done ? `<s>${esc(t.title)}</s>` : esc(t.title)}</span>${t.time ? `<small>${esc(t.time)}</small>` : ''}${sub ? `<em>${sub}</em>` : ''}</button>`;
    }).join('') : `<p class="cal-empty">${key < today ? (doneLog ? `这天完成了 ${doneLog} 件` : '这天没有安排') : '这天还没有安排'}</p>`;
    if (list.length && doneLog) $('cal-day-list').insertAdjacentHTML('beforeend', `<p class="cal-empty">这天完成了 ${doneLog} 件</p>`);
    const past = key < today, future = key > today;
    $('cal-add-open').hidden = past;
    $('cal-add-label').textContent = key === today ? '今天加一件…' : `${mm}月${dd}日要做的事…`;
    $('cal-note').textContent = past ? '过去的日子不能加待办' : future ? '到这天会自动出现在清单和锁屏上；加的时候可以选提前几天显示' : '';
    icons($('calendar-panel'));
  }
  $('open-calendar').addEventListener('click', () => { cal.day = dayKey(); cal.month = cal.day.slice(0, 7); setView('calendar'); });
  $('calendar-back').addEventListener('click', () => setView('tasks'));
  $('cal-today').addEventListener('click', () => { cal.day = dayKey(); cal.month = cal.day.slice(0, 7); renderCalendar(); });
  $('calendar-panel').addEventListener('click', e => {
    const b = e.target.closest('[data-cal-shift],[data-cal-day],[data-cal-task]'); if (!b) return;
    if (b.dataset.calShift) {
      const [y, m] = cal.month.split('-').map(Number), d = new Date(y, m - 1 + Number(b.dataset.calShift), 1);
      cal.month = dayKey(d).slice(0, 7);
      cal.day = cal.month === dayKey().slice(0, 7) ? dayKey() : `${cal.month}-01`;
    } else if (b.dataset.calDay) { cal.day = b.dataset.calDay; cal.month = cal.day.slice(0, 7); }
    else if (b.dataset.calTask) { openEdit(b.dataset.calTask); return; }
    renderCalendar();
  });
  /* 加一件: the full add sheet (time, 提醒, 重复, 分组, 时长, 提前显示), set to the chosen day; closing it comes back here */
  function presetAddDay(key) {
    const today = dayKey();
    if (key > today) { $('task-when').value = addManual.when = 'pick'; $('task-date').value = addManual.date = key; }
    else { $('task-when').value = addManual.when = 'today'; $('task-date').value = addManual.date = ''; }
    $('task-lead').value = '0';
    renderAddChips(); icons($('add-form'));
  }
  $('cal-add-open').addEventListener('click', () => {
    const key = cal.day; if (key < dayKey()) return;
    openAdd();
    document.body.dataset.calReturn = key;
    presetAddDay(key);
  });
  // after each add from the calendar the sheet stays on that day
  window.addEventListener('suisui:added', () => { const key = document.body.dataset.calReturn; if (key) presetAddDay(key); });
  /* ---------- Review: what got done this week / month, as a table and as a designed image ---------- */
  const review = { period: 'week', offset: 0, group: 'all' };
  const WEEK_SHORT = ['日', '一', '二', '三', '四', '五', '六'];
  function reviewRange() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let start, end;
    if (review.period === 'week') {
      start = new Date(today); start.setDate(today.getDate() - (today.getDay() + 6) % 7 + review.offset * 7);
      end = new Date(start); end.setDate(start.getDate() + 7);
    } else if (review.period === 'year') {
      start = new Date(today.getFullYear() + review.offset, 0, 1);
      end = new Date(today.getFullYear() + review.offset + 1, 0, 1);
    } else {
      start = new Date(today.getFullYear(), today.getMonth() + review.offset, 1);
      end = new Date(today.getFullYear(), today.getMonth() + review.offset + 1, 1);
    }
    const days = [];
    for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) days.push(new Date(d));
    return { start, end, days };
  }
  function reviewData() {
    const { start, end, days } = reviewRange();
    const inRange = state.log.filter(e => e.at >= start.getTime() && e.at < end.getTime());
    const entries = inRange.filter(e => review.group === 'all' || groupOf(e.group).id === review.group);
    const perDay = days.map(d => { const k = dayKey(d); return { date: d, key: k, items: entries.filter(e => dayKey(new Date(e.at)) === k) }; });
    const minutes = entries.reduce((sum, e) => sum + (e.min || 0), 0);
    const mix = state.groups.map(g => ({ group: g, count: inRange.filter(e => groupOf(e.group).id === g.id).length })).filter(m => m.count);
    const md = new Intl.DateTimeFormat(LOC(), { month: 'long', day: 'numeric' });
    const last = new Date(end); last.setDate(last.getDate() - 1);
    const title = review.period === 'week' ? `${md.format(start)} – ${md.format(last)}`
      : review.period === 'year' ? (LOC() === 'en-US' ? String(start.getFullYear()) : `${start.getFullYear()}年`)
      : (LOC() === 'en-US' ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(start) : `${start.getFullYear()}年${start.getMonth() + 1}月`);
    const relative = review.period === 'week' ? ['本周', '上周'][-review.offset] || `${-review.offset} 周前`
      : review.period === 'year' ? ['今年', '去年'][-review.offset] || `${-review.offset} 年前`
      : ['本月', '上个月'][-review.offset] || `${-review.offset} 个月前`;
    // the chart: one bar a day, or one a month for a year
    const buckets = review.period === 'year'
      ? Array.from({ length: 12 }, (_, m) => ({ date: new Date(start.getFullYear(), m, 1), month: m, key: `m${m}`, items: entries.filter(e => new Date(e.at).getMonth() === m), now: start.getFullYear() === new Date().getFullYear() && m === new Date().getMonth() }))
      : perDay.map(x => ({ ...x, now: x.key === dayKey() }));
    const elapsed = Math.max(1, Math.min(days.length, Math.ceil((Math.min(Date.now(), end.getTime()) - start.getTime()) / 864e5)));
    return { start, end, last, days, perDay, buckets, entries, minutes, mix, title, relative, activeDays: perDay.filter(d => d.items.length).length, elapsed, groupName: review.group === 'all' ? '全部' : groupOf(review.group).name };
  }
  const focusText = min => min >= 60 ? { value: (min / 60).toFixed(min % 60 ? 1 : 0), unit: '小时专注' } : { value: String(min), unit: '分钟专注' };
  function renderReview() {
    const d = reviewData();
    document.querySelectorAll('[data-period]').forEach(b => { b.classList.toggle('active', b.dataset.period === review.period); b.setAttribute('aria-pressed', String(b.dataset.period === review.period)); });
    $('review-range').textContent = d.title;
    $('review-range-sub').textContent = d.relative;
    $('review-next').disabled = review.offset >= 0;
    if (review.group !== 'all' && !state.groups.some(g => g.id === review.group)) review.group = 'all';
    $('review-groups').innerHTML = [{ id: 'all', name: '全部' }, ...state.groups].map(g => `<button type="button" class="chip${review.group === g.id ? ' active' : ''}" data-review-group="${esc(g.id)}" aria-pressed="${review.group === g.id}">${g.color ? `<span class="dot" style="background:${g.color}"></span>` : ''}${esc(g.name)}</button>`).join('');
    $('rs-count').textContent = String(d.entries.length);
    const f = focusText(d.minutes);
    $('rs-focus').textContent = f.value; $('rs-focus-unit').textContent = f.unit;
    $('rs-days').innerHTML = `${Number(d.activeDays)}<small>/${Number(d.elapsed)}</small>`; $('rs-days-unit').textContent = '天有完成';
    const max = Math.max(1, ...d.buckets.map(x => x.items.length));
    const month = review.period === 'month', year = review.period === 'year';
    $('review-chart').classList.toggle('is-month', month);
    $('review-chart').classList.toggle('is-year', year);
    $('review-chart').previousElementSibling.textContent = year ? '每月完成' : '每天完成';
    $('review-chart').innerHTML = d.buckets.map(x => { const n = x.items.length, day = x.date.getDate(); const label = year ? `${x.month + 1}` : month ? ([1, 5, 10, 15, 20, 25, 30].includes(day) ? day : '') : WEEK_SHORT[x.date.getDay()]; const tip = year ? `${x.month + 1}月` : new Intl.DateTimeFormat(LOC(), { month: LOC() === 'en-US' ? 'short' : 'long', day: 'numeric' }).format(x.date); return `<div class="bar${n === max && n ? ' is-top' : ''}${x.now ? ' is-today' : ''}" title="${tip} · ${n} 件"><span class="bar-val">${n || ''}</span><i style="--h:${n / max}"></i><span class="bar-label">${label}</span></div>`; }).join('');
    const mixTotal = d.mix.reduce((s, m) => s + m.count, 0);
    $('review-mix-card').hidden = !mixTotal;
    $('review-mix').innerHTML = d.mix.map(m => `<i style="flex:${m.count};background:${m.group.color}"></i>`).join('');
    $('review-legend').innerHTML = d.mix.map(m => `<span><span class="dot" style="background:${m.group.color}"></span>${esc(m.group.name)} ${m.count} · ${Math.round(m.count / mixTotal * 100)}%</span>`).join('');
    const wd = new Intl.DateTimeFormat(LOC(), { month: 'long', day: 'numeric', weekday: 'short' });
    const daysWith = [...d.perDay].reverse().filter(x => x.items.length);
    $('review-table').innerHTML = daysWith.length ? daysWith.map(x => `<div class="rt-day"><div class="rt-date"><span>${wd.format(x.date)}</span><span>${x.items.length} 件</span></div>${x.items.map(e => `<div class="rt-row"><span class="dot" style="background:${groupOf(e.group).color}"></span><span class="rt-title">${esc(e.title)}</span><span class="rt-min">${e.min ? durationText(e.min) : ''}</span></div>`).join('')}</div>`).join('')
      : `<div class="review-empty">${icon('calendar-check')}<span>${review.offset === 0 ? '这段时间还没有完成的事，完成后会出现在这里。' : '这段时间没有完成记录。'}</span></div>`;
    $('review-export').disabled = !d.entries.length;
    icons($('review-panel'));
  }

  /* Poster: a 1080px-wide image drawn on a canvas, so it looks the same on every phone. */
  function loadImage(src) { return new Promise(resolve => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; }); }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function fitText(ctx, text, width) { if (ctx.measureText(text).width <= width) return text; let t = text; while (t.length && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1); return `${t}…`; }
  async function drawPoster(d) {
    const W = 1080, P = 72, F = '-apple-system, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
    const font = (w, s) => `${w} ${s}px ${F}`;
    const ac = accentOf(state.settings), accent = ac === 'lime' ? '#1d1d1f' : palette[ac][0], R = Object.fromEntries(RAMP_STEPS.map((k, i) => [k, ramps[ac === 'lime' ? 'ink' : ac][i]]));
    const daysWith = [...d.perDay].reverse().filter(x => x.items.length);
    const MAX_ROWS = 36;
    let rows = 0; const blocks = [];
    for (const x of daysWith) { if (rows >= MAX_ROWS) break; const items = x.items.slice(0, MAX_ROWS - rows); rows += items.length; blocks.push({ ...x, items }); }
    const hidden = d.entries.length - rows;
    const tableH = blocks.reduce((h, b) => h + 70 + b.items.length * 66, 0) + (hidden > 0 ? 64 : 0) + 120;
    const H = 640 + 420 + (d.mix.length ? 230 : 0) + tableH + 200;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    // paper
    ctx.fillStyle = '#f5f5f3'; ctx.fillRect(0, 0, W, H);
    // hero
    const g = ctx.createLinearGradient(0, 0, W, 640); g.addColorStop(0, R['700']); g.addColorStop(.6, R['800']); g.addColorStop(1, R['950']);
    ctx.fillStyle = g; roundRect(ctx, 0, 0, W, 640, [0, 0, 56, 56]); ctx.fill();
    // fragments ring (the 碎点 mark), large and faint on the right
    for (let i = 0; i < 18; i++) { const a = (-80 + i * 19) * Math.PI / 180, t = i / 17; ctx.globalAlpha = .08 + t * .22; ctx.fillStyle = R['200']; ctx.beginPath(); ctx.arc(860 + 210 * Math.cos(a), 250 + 210 * Math.sin(a), 6 + t * 16, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    const logo = await loadImage('icons/icon-192.png');
    if (logo) { ctx.save(); roundRect(ctx, P, 74, 72, 72, 18); ctx.clip(); ctx.drawImage(logo, P, 74, 72, 72); ctx.restore(); }
    ctx.fillStyle = '#ffffffcc'; ctx.font = font(600, 28); ctx.fillText('碎碎清单', P + 92, 122);
    const P_WORD = { week: ['WEEKLY  REVIEW', ['本周', '上周'], '每周回顾'], month: ['MONTHLY  REVIEW', ['本月', '上月'], '每月回顾'], year: ['YEARLY  REVIEW', ['今年', '去年'], '每年回顾'] }[review.period];
    ctx.fillStyle = R['300']; ctx.font = font(700, 24); ctx.fillText(P_WORD[0].split('').join(String.fromCharCode(8202)), P, 232);
    ctx.fillStyle = '#fff'; ctx.font = font(800, 92); ctx.fillText(P_WORD[1][-review.offset] ? `${P_WORD[1][-review.offset]}回顾` : P_WORD[2], P, 336);
    ctx.fillStyle = '#ffffffb3'; ctx.font = font(500, 34); ctx.fillText(`${d.title}${d.groupName !== '全部' ? ` · ${d.groupName}` : ''}`, P, 396);
    const f = focusText(d.minutes);
    [[String(d.entries.length), '件完成'], [f.value, f.unit], [`${d.activeDays}/${d.elapsed}`, '天有完成']].forEach(([v, u], i) => {
      const x = P + i * 330;
      ctx.fillStyle = '#fff'; ctx.font = font(800, 84); ctx.fillText(v, x, 540);
      ctx.fillStyle = '#ffffffa6'; ctx.font = font(500, 28); ctx.fillText(u, x, 588);
    });
    // chart card
    let y = 680;
    const card = (h) => { ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#00000014'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10; roundRect(ctx, 40, y, W - 80, h, 40); ctx.fill(); ctx.shadowColor = 'transparent'; };
    card(380);
    ctx.fillStyle = '#1c1c1e'; ctx.font = font(700, 34); ctx.fillText(review.period === 'year' ? '每月完成' : '每天完成', P + 8, y + 70);
    const max = Math.max(1, ...d.buckets.map(x => x.items.length));
    const n = d.buckets.length, cx0 = P + 8, cw = W - 2 * (P + 8), slot = cw / n, bw = Math.min(64, slot * .62), base = y + 300;
    d.buckets.forEach((x, i) => {
      const c = x.items.length, h = c ? Math.max(10, (c / max) * 170) : 6, bx = cx0 + i * slot + (slot - bw) / 2;
      ctx.fillStyle = c === max && c ? accent : (c ? R['200'] : '#ececef'); roundRect(ctx, bx, base - h, bw, h, Math.min(16, bw / 2)); ctx.fill();
      if (c && (n <= 12 || c === max)) { ctx.fillStyle = '#3a3a3c'; ctx.font = font(700, n <= 12 ? 28 : 22); ctx.textAlign = 'center'; ctx.fillText(String(c), bx + bw / 2, base - h - 14); ctx.textAlign = 'left'; }
      const day = x.date.getDate(); const lab = review.period === 'year' ? `${x.month + 1}月` : n <= 7 ? `周${WEEK_SHORT[x.date.getDay()]}` : ([1, 5, 10, 15, 20, 25, 30].includes(day) ? String(day) : '');
      if (lab) { ctx.fillStyle = '#8e8e93'; ctx.font = font(500, 24); ctx.textAlign = 'center'; ctx.fillText(lab, bx + bw / 2, base + 44); ctx.textAlign = 'left'; }
    });
    y += 420;
    // mix card
    if (d.mix.length) {
      card(190);
      ctx.fillStyle = '#1c1c1e'; ctx.font = font(700, 34); ctx.fillText('分组占比', P + 8, y + 70);
      const total = d.mix.reduce((s, m) => s + m.count, 0); let bx = P + 8; const bwid = W - 2 * (P + 8);
      ctx.save(); roundRect(ctx, bx, y + 96, bwid, 22, 11); ctx.clip();
      d.mix.forEach(m => { const w = bwid * m.count / total; ctx.fillStyle = m.group.color; ctx.fillRect(bx, y + 96, w + 1, 22); bx += w; });
      ctx.restore();
      let lx = P + 8; ctx.font = font(500, 26);
      d.mix.forEach(m => { const label = `${m.group.name} ${m.count} · ${Math.round(m.count / total * 100)}%`; ctx.fillStyle = m.group.color; ctx.beginPath(); ctx.arc(lx + 8, y + 155, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4a5550'; ctx.fillText(label, lx + 24, y + 164); lx += ctx.measureText(label).width + 64; });
      y += 230;
    }
    // table card
    card(tableH);
    ctx.fillStyle = '#1c1c1e'; ctx.font = font(700, 34); ctx.fillText('做了什么', P + 8, y + 70);
    let ty = y + 120;
    const wd = new Intl.DateTimeFormat(LOC(), { month: 'numeric', day: 'numeric', weekday: 'short' });
    if (!blocks.length) { ctx.fillStyle = '#8e8e93'; ctx.font = font(500, 28); ctx.fillText('这段时间还没有完成记录', P + 8, ty + 20); }
    blocks.forEach(b => {
      ctx.fillStyle = '#8e8e93'; ctx.font = font(600, 24); ctx.fillText(wd.format(b.date), P + 8, ty + 28);
      ctx.textAlign = 'right'; ctx.fillText(`${b.items.length} 件`, W - P - 8, ty + 28); ctx.textAlign = 'left';
      ty += 54;
      b.items.forEach((e, i) => {
        if (i) { ctx.fillStyle = '#ededf0'; ctx.fillRect(P + 40, ty - 4, W - 2 * P - 48, 2); }
        ctx.fillStyle = groupOf(e.group).color; ctx.beginPath(); ctx.arc(P + 16, ty + 28, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1d1d1f'; ctx.font = font(500, 32);
        const minText = e.min ? durationText(e.min) : '';
        ctx.fillText(fitText(ctx, e.title, W - 2 * P - 80 - (minText ? 150 : 0)), P + 44, ty + 40);
        if (minText) { ctx.fillStyle = accent; ctx.font = font(600, 26); ctx.textAlign = 'right'; ctx.fillText(minText, W - P - 8, ty + 38); ctx.textAlign = 'left'; }
        ty += 66;
      });
      ty += 16;
    });
    if (hidden > 0) { ctx.fillStyle = '#8e8e93'; ctx.font = font(500, 26); ctx.fillText(`… 还有 ${hidden} 件`, P + 44, ty + 24); }
    // footer
    const fy = H - 96;
    ctx.fillStyle = '#a1a1a6'; ctx.font = font(500, 24);
    ctx.fillText('碎碎清单 · 小事一件一件做完', P, fy);
    ctx.textAlign = 'right'; ctx.fillText(`生成于 ${new Intl.DateTimeFormat(LOC(), { year: 'numeric', month: 'numeric', day: 'numeric' }).format(new Date())}`, W - P, fy); ctx.textAlign = 'left';
    return canvas;
  }
  let posterBlob = null, posterName = '';
  async function exportPoster() {
    const d = reviewData();
    const canvas = await drawPoster(d);
    posterName = `碎碎清单-${review.period === 'week' ? '周' : '月'}回顾-${dayKey(d.start)}.png`;
    const url = canvas.toDataURL('image/png');
    posterBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    $('poster-image').src = url;
    $('poster-note').textContent = PREVIEW ? '预览页不能直接保存：在手机上长按图片即可保存到相册。' : NATIVE ? '' : isIOS() ? '点“保存图片”后选“存储图像”，或长按图片保存到相册。' : '';
    $('poster-save').hidden = PREVIEW;
    $('poster-dialog').showModal(); icons($('poster-dialog'));
  }
  async function savePoster() {
    if (!posterBlob) return;
    if (NATIVE?.saveImage) {
      const url = $('poster-image').src;
      try { NATIVE.saveImage(url.slice(url.indexOf(',') + 1), posterName); } catch { showToast('保存失败，请长按图片保存'); }
      return;
    }
    const file = new File([posterBlob], posterName, { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: '碎碎清单回顾' }); return; } } catch (error) { if (error?.name === 'AbortError') return; }
    const url = URL.createObjectURL(posterBlob), a = document.createElement('a');
    a.href = url; a.download = posterName; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('图片已保存');
  }
  window.suisuiImageSaved = ok => showToast(ok ? '已保存到相册（图片 / 碎碎清单）' : '没有保存');

  /* ---------- Quick add: understands 明天 / 周五 / 11月5日 / 每天 / 工作日 / 每周三 / 30分钟 / 1小时 / #分组 ---------- */
  const CN_NUM = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  function cnNumber(s) {
    if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
    if (s === '半') return .5;
    if (!/^[零一二两三四五六七八九十]+$/.test(s)) return NaN;
    if (s.includes('十')) { const [a, b] = s.split('十'); return (a ? CN_NUM[a] : 1) * 10 + (b ? CN_NUM[b] : 0); }
    return [...s].reduce((n, c) => n * 10 + CN_NUM[c], 0);
  }
  const DAY_CN = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  const DAY_EN = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  function parseQuick(text) {
    let rest = ` ${text} `;
    const found = {}, hits = [];
    const take = (re, fn) => { const m = rest.match(re); if (!m) return; if (fn(m) !== false) { rest = rest.replace(m[0], ' '); hits.push(m[0].trim()); } };
    const today = dayKey();
    // Clock time: 下午3点 / 3点半 / 晚上8点15 / 15:30 / 9：00
    take(/(明早|明晚|明天早上|明天晚上|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|凌晨)?\s*(\d{1,2}|[一二两三四五六七八九十]+)\s*(?:[:：](\d{2})|点(?:钟)?\s*(半|一刻|三刻|(\d{1,2}|[一二三四五六七八九十]+)\s*分?(?!钟))?)/, m => {
      let h = cnNumber(m[2]); if (!(h >= 0 && h <= 24)) return false;
      if (!m[1] && !m[3] && !/点/.test(m[0])) return false;
      let min = m[3] ? Number(m[3]) : m[4] === '半' ? 30 : m[4] === '一刻' ? 15 : m[4] === '三刻' ? 45 : m[5] ? cnNumber(m[5]) : 0;
      if (!(min >= 0 && min < 60)) return false;
      if (/下午|傍晚|晚上|今晚|明晚/.test(m[1] || '') && h < 12) h += 12;
      if (m[1] === '中午' && h < 11) h += 12;
      if (h === 24) h = 0;
      found.time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      if (m[1] === '今晚') found.date = today;
      if (/^明/.test(m[1] || '')) found.date = addDays(today, 1);
    });
    // English: 3pm, 3:30 pm, at 9am, noon
    if (!found.time) take(/(?:\bat\s+)?\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i, m => {
      let h = Number(m[1]), min = Number(m[2] || 0); if (h < 1 || h > 12 || min > 59) return false;
      if (/p/i.test(m[3]) && h < 12) h += 12; if (/a/i.test(m[3]) && h === 12) h = 0;
      found.time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    });
    if (!found.time) take(/\b(?:at\s+)?noon\b/i, () => { found.time = '12:00'; });
    take(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i, m => { const n = Number(m[1]); if (!(n > 0) || n > 10) return false; found.duration = Math.round(n * 60); });
    if (!found.duration) take(/\b(\d+)\s*(?:minutes?|mins?)\b/i, m => { const n = Number(m[1]); if (!(n > 0) || n > 600) return false; found.duration = n; });
    if (!found.duration) take(/(\d+(?:\.\d+)?|[一二两三四五六七八九十半]+)\s*(?:个)?\s*(小时|钟头|h)(?:半)?/i, m => { const n = cnNumber(m[1]); if (!(n > 0)) return false; found.duration = Math.round(n * 60 + (m[0].endsWith('半') ? 30 : 0)); });
    if (!found.duration) take(/半小时/, () => { found.duration = 30; });
    if (!found.duration) take(/(\d+|[一二两三四五六七八九十]+)\s*(分钟|分|min|m)(?![a-z])/i, m => { const n = cnNumber(m[1]); if (!(n > 0) || n > 600) return false; found.duration = Math.round(n); });
    take(/每(?:个)?工作日|工作日|\b(?:every\s+)?weekdays?\b/i, () => { found.repeat = 'weekdays'; });
    if (!found.repeat) take(/\b(?:every\s*day|everyday|daily)\b/i, () => { found.repeat = 'daily'; });
    if (!found.repeat) take(/\bevery\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i, m => { found.repeat = 'weekly'; found.repeatDay = DAY_EN[m[1].toLowerCase()]; });
    if (!found.repeat) take(/每天|每日|天天/, () => { found.repeat = 'daily'; });
    if (!found.repeat) take(/每(?:周|星期|礼拜)([一二三四五六日天])/, m => { found.repeat = 'weekly'; found.repeatDay = DAY_CN[m[1]]; });
    if (!found.repeat) {
      take(/大后天/, () => { found.date = addDays(today, 3); });
      if (!found.date) take(/后天/, () => { found.date = addDays(today, 2); });
      if (!found.date) take(/明天|明日/, () => { found.date = addDays(today, 1); });
      if (!found.date) take(/今天|今日/, () => { found.date = today; });
      if (!found.date) take(/\b(?:tomorrow|tmr|tmrw)\b/i, () => { found.date = addDays(today, 1); });
      if (!found.date) take(/\btoday\b|\btonight\b/i, () => { found.date = today; });
      if (!found.date) take(/\b(?:(next)\s+|on\s+)?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday|s)?\b/i, m => {
        const target = DAY_EN[m[2].toLowerCase()], now = weekday(today);
        let diff = (target - now + 7) % 7; if (m[1] && diff === 0) diff = 7; else if (m[1]) diff += diff < 7 && diff > 0 ? 0 : 0;
        found.date = addDays(today, diff || 0);
      });
      else take(/今天|今日/, () => {});
      if (!found.date) take(/(下)?(?:周|星期|礼拜)([一二三四五六日天])/, m => {
        const target = DAY_CN[m[2]], now = weekday(today), mondayOffset = (now + 6) % 7;
        let diff = ((target + 6) % 7) - mondayOffset; // days from today within this Mon–Sun week
        if (m[1]) diff += 7; else if (diff < 0) diff += 7;
        found.date = addDays(today, diff);
      });
      if (!found.date) take(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?|(\d{1,2})\/(\d{1,2})(?!\d)/, m => {
        const mo = Number(m[1] || m[3]), d = Number(m[2] || m[4]); if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
        const y = new Date().getFullYear(); let key = dayKey(new Date(y, mo - 1, d)); if (key < today) key = dayKey(new Date(y + 1, mo - 1, d));
        found.date = key;
      });
    }
    take(/[#＃](\S+)/, m => { const g = state.groups.find(x => x.name === m[1] || x.name.toLowerCase() === m[1].toLowerCase()); if (!g) return false; found.group = g.id; });
    const title = rest.replace(/\s+/g, ' ').trim().replace(/^[，,、\s]+|[，,、\s]+$/g, '');
    return { ...found, title, hits };
  }
  // Keeps what the user tapped in the chips, so typing only overrides what the text actually says.
  const addManual = { when: 'today', date: '', repeat: 'none', duration: 0, custom: false, time: '', customTime: false };
  let quickOff = false;
  function applyQuickParse() {
    const raw = $('task-input').value;
    const p = quickOff ? { title: raw.trim(), hits: [] } : parseQuick(raw);
    const date = p.date ?? null;
    if (date === null) { $('task-when').value = addManual.when; $('task-date').value = addManual.date; }
    else if (date === dayKey()) { $('task-when').value = 'today'; }
    else if (date === addDays(dayKey(), 1)) { $('task-when').value = 'tomorrow'; }
    else { $('task-when').value = 'pick'; $('task-date').value = date; }
    $('task-repeat').value = p.repeat || addManual.repeat;
    const duration = p.duration ?? addManual.duration;
    $('task-duration').value = String(duration);
    customDuration.add = p.duration ? !DURATIONS.includes(p.duration) : addManual.custom;
    if (customDuration.add) $('task-duration-custom').value = String(duration || '');
    if (p.group) addGroupId = p.group;
    $('task-time').value = p.time || addManual.time;
    quickRepeatDay = p.repeat === 'weekly' ? p.repeatDay : null;
    const bits = [];
    if (p.repeat) bits.push(p.repeat === 'weekly' ? `每周${WEEK[p.repeatDay].slice(1)}` : repeats[p.repeat]);
    if (p.date) bits.push(dateLabel(p.date));
    if (p.time) bits.push(p.time);
    if (p.duration) bits.push(durationText(p.duration));
    if (p.group) bits.push(groupOf(p.group).name);
    $('parse-hint').hidden = !bits.length;
    $('parse-hint').innerHTML = bits.length ? `${icon('sparkles')}<span>已识别：${bits.map(esc).join(' · ')}</span><button type="button" class="parse-off" id="parse-off">保留原文</button>` : '';
    renderAddChips(); icons($('add-form'));
    return p;
  }
  let quickRepeatDay = null;

  /* ---------- Reminders: tasks with a time ring on the day they are due ---------- */
  // Android schedules real alarms natively (works with the app closed); here the open app shows them too.
  const fired = new Set();
  function reminderAt(t, key = dayKey()) { if (!t.time) return 0; const [y, m, d] = key.split('-').map(Number), [hh, mm] = t.time.split(':').map(Number); return new Date(y, m - 1, d, hh, mm).getTime(); }
  function checkReminders() {
    const now = Date.now();
    for (const t of pending()) {
      // 1.47: every time reminds (a pop-up); 响铃 adds the sound
      if (t.date && t.date > dayKey()) continue; // shown early (提前显示): remind on the date itself
      const at = reminderAt(t); const key = `${t.id}@${at}`;
      if (!at || now < at || now - at > 120000 || fired.has(key)) continue;
      fired.add(key);
      haptic('done');
      try { navigator.vibrate?.([80, 60, 80]); } catch { /* optional */ }
      showToast(`⏰ ${t.time} ${t.title}`, () => {
        const button = document.querySelector(`.task-row[data-task-id="${CSS.escape(t.id)}"] .check-task`);
        if (button) complete(t.id, button); else if (!t.done) { markDone(t); save(); render(); }
      }, '完成', 60000);
      if (!NATIVE && document.visibilityState === 'hidden' && notifySupported() && Notification.permission === 'granted') {
        navigator.serviceWorker.ready.then(r => r.showNotification(`⏰ ${t.time} ${t.title}`, { tag: `remind-${t.id}`, icon: 'icons/icon-192.png', silent: false, requireInteraction: !!t.ring, data: { url: './' } })).catch(() => {});
      }
    }
  }
  setInterval(checkReminders, 15000);

  /* ---------- Search: tasks, notes, subtasks and history ---------- */
  function openSearch() {
    if (document.body.dataset.view !== 'tasks') setView('tasks');
    document.body.classList.add('searching');
    $('search-bar').hidden = false; $('search-input').value = ''; renderSearch();
    $('search-input').focus();
  }
  function closeSearch() {
    if (!document.body.classList.contains('searching')) return false;
    document.body.classList.remove('searching'); $('search-bar').hidden = true; $('search-results').hidden = true; $('search-input').blur();
    return true;
  }
  function renderSearch() {
    const q = $('search-input').value.trim().toLowerCase();
    const box = $('search-results');
    box.hidden = false;
    if (!q) { box.innerHTML = `<p class="search-tip">${icon('sparkles')}可以搜标题、备注、子任务，也能搜到历史里完成过的事。</p>`; icons(box); return; }
    const hit = t => [t.title, t.note, ...(t.subtasks || []).map(s => s.title)].some(v => v && v.toLowerCase().includes(q));
    const open = state.tasks.filter(t => !t.done && hit(t)), done = state.tasks.filter(t => t.done && hit(t)), old = state.archive.filter(hit).slice(-30).reverse();
    const doneRow = (t, label) => `<div class="done-row">${icon('circle-check')}<s class="done-text">${esc(t.title)}</s><span class="archive-date">${label}</span></div>`;
    const fmt = new Intl.DateTimeFormat(LOC(), { month: 'numeric', day: 'numeric' });
    box.innerHTML = (open.length ? `<div class="list-heading"><span>待完成</span><span>${open.length}</span></div><div class="task-list">${open.map(row).join('')}</div>` : '')
      + (done.length ? `<div class="list-heading"><span>今天已完成</span><span>${done.length}</span></div>${done.map(t => doneRow(t, '今天')).join('')}` : '')
      + (old.length ? `<div class="list-heading"><span>历史</span><span>${old.length}</span></div>${old.map(t => doneRow(t, fmt.format(t.completedAt || t.archivedAt))).join('')}` : '')
      || `<div class="empty-state">${icon('search-x')}<span>没有找到“${esc($('search-input').value.trim())}”</span></div>`;
    icons(box);
  }

  /* ---------- Timer: tasks with a duration get a start button and a countdown ---------- */
  // One timer at a time. state.timer = { id, total, endsAt (running) | left (paused) }; it survives reloads,
  // and the Android app shows it as a countdown notification with an alarm when it ends.
  const DURATIONS = [15, 25, 30, 45, 60];
  const timerLeft = t => t ? (t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.left) : 0;
  const clockText = ms => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const durationText = min => min >= 60 && min % 60 === 0 ? `${min / 60}小时` : `${min}分钟`;
  function syncNativeTimer() {
    if (!NATIVE?.setTimer) return;
    const t = state.timer, task = t && state.tasks.find(x => x.id === t.id);
    try { NATIVE.setTimer(t && task ? JSON.stringify({ id: task.id, title: task.title, endsAt: t.endsAt, left: t.left, total: t.total, ring: !!task.durRing }) : ''); } catch { /* optional */ }
  }
  /** Stop the current timer and credit the time spent to its task (all of it when it ran out). */
  function settleTimer(finished) {
    const t = state.timer;
    if (!t) return;
    const task = state.tasks.find(x => x.id === t.id);
    if (task) {
      const left = finished ? 0 : Math.max(0, timerLeft(t));
      task.focusMs = (task.focusMs || 0) + (t.total - left);
      task.leftMs = left; // keep where this task's timer stood, so returning resumes it
    }
    state.timer = null;
    syncNativeTimer();
  }
  function startTimer(id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || task.done || !task.duration) return;
    const t = state.timer;
    if (t && t.id === id) { // pause / resume
      if (t.endsAt) { t.left = timerLeft(t); t.endsAt = 0; showToast('已暂停计时'); }
      else { t.endsAt = Date.now() + t.left; t.left = 0; }
    } else {
      if (t) settleTimer(false); // the previous task pauses and keeps its remaining time
      const total = task.duration * 60000, left = task.leftMs > 0 ? Math.min(task.leftMs, total) : total;
      state.timer = { id, total, endsAt: Date.now() + left, left: 0 };
      task.leftMs = 0;
      showToast(left < total ? `继续计时：${task.title} · 剩 ${clockText(left)}` : `开始计时：${task.title} · ${durationText(task.duration)}`);
    }
    haptic();
    syncNativeTimer(); save(); render(); tickTimer();
  }
  function stopTimer() {
    if (!state.timer) return;
    const id = state.timer.id;
    settleTimer(false); const task = state.tasks.find(x => x.id === id); if (task) task.leftMs = 0; // ending resets it
    save(); render(); showToast('已结束计时');
  }
  function finishTimer() {
    const t = state.timer, task = t && state.tasks.find(x => x.id === t.id);
    settleTimer(true); save(); render();
    if (!task) return;
    haptic('done');
    try { navigator.vibrate?.(task.durRing ? [400, 200, 400, 200, 400] : [120, 80, 120]); } catch { /* optional */ }
    // 响铃提醒 in the browser (the apps ring with the phone's ringtone through their own notification)
    if (task.durRing && !NATIVE?.setTimer) ringChime();
    showToast(`时间到：${task.title}`, () => {
      const button = document.querySelector(`.task-row[data-task-id="${CSS.escape(task.id)}"] .check-task`) || document.querySelector(`.lock-task[data-id="${CSS.escape(task.id)}"]`);
      if (button) complete(task.id, button); else if (!task.done) { markDone(task); save(); render(); }
    }, '标记完成', 15000);
  }
  /** A few seconds of soft chimes from the page itself (web only); tapping anywhere stops it. */
  let chimeStop = null;
  function ringChime() {
    try {
      chimeStop?.(); const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      const ac = new Ctx(), t0 = ac.currentTime;
      for (let i = 0; i < 6; i++) for (const [f, d] of [[880, 0], [1320, .16]]) {
        const o = ac.createOscillator(), g = ac.createGain(), at = t0 + i * 1.1 + d;
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.22, at + .02); g.gain.exponentialRampToValueAtTime(.001, at + .5); o.start(at); o.stop(at + .55);
      }
      const stop = () => { try { ac.close(); } catch { /* closed */ } chimeStop = null; removeEventListener('pointerdown', stop, true); };
      chimeStop = stop; addEventListener('pointerdown', stop, true); setTimeout(stop, 7000);
    } catch { /* no sound */ }
  }
  // Live update of every countdown on screen, once a second while a timer runs.
  function tickTimer() {
    const t = state.timer;
    if (!t) return;
    const left = timerLeft(t);
    if (t.endsAt && left <= 0) { finishTimer(); return; }
    document.querySelectorAll('[data-timer-text]').forEach(el => { el.textContent = clockText(left); });
    document.querySelectorAll('[data-timer-progress]').forEach(el => { el.style.setProperty('--p', String(1 - left / t.total)); });
  }
  setInterval(tickTimer, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tickTimer(); });
  // Always-visible focus bar while a timer runs: above the tab bar in the app, under the clock on the lock view.
  function renderFocusBar() {
    const t = state.timer, task = t && state.tasks.find(x => x.id === t.id);
    const bar = $('focus-bar');
    bar.hidden = !task;
    document.body.classList.toggle('has-focus', !!task);
    if (!task) return;
    $('focus-title').textContent = task.title;
    $('focus-state').textContent = t.endsAt ? '专注中' : '已暂停';
    bar.classList.toggle('is-paused', !t.endsAt);
    $('focus-toggle').innerHTML = icon(t.endsAt ? 'pause' : 'play');
    $('focus-toggle').setAttribute('aria-label', t.endsAt ? '暂停计时' : '继续计时');
    icons(bar);
    tickTimer();
  }
  function timerPill(t, cls = 'timer-pill') {
    if (!t.duration || t.done) return '';
    const run = state.timer?.id === t.id ? state.timer : null;
    if (!run) return `<button class="${cls}" data-action="timer" data-id="${esc(t.id)}" aria-label="开始计时 ${durationText(t.duration)}：${esc(t.title)}">${icon('play')}<span>${t.duration >= 60 && t.duration % 60 === 0 ? `${t.duration / 60}小时` : `${t.duration}分`}</span></button>`;
    const left = timerLeft(run);
    return `<button class="${cls} is-on${run.endsAt ? ' is-running' : ' is-paused'}" data-action="timer" data-id="${esc(t.id)}" data-timer-progress style="--p:${1 - left / run.total}" aria-label="${run.endsAt ? '暂停' : '继续'}计时：${esc(t.title)}">${icon(run.endsAt ? 'pause' : 'play')}<span data-timer-text>${clockText(left)}</span></button>`;
  }

  /* ---------- Feel: haptics, swipe rows ---------- */
  // A short tick when a gesture arms and when a task is done. Android app: native haptics; Android Chrome: vibrate.
  function haptic(kind = 'tick') {
    try { if (NATIVE?.haptic) NATIVE.haptic(kind); else navigator.vibrate?.(kind === 'done' ? 14 : 6); } catch { /* optional */ }
  }
  function deleteTask(id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    const index = state.tasks.indexOf(task);
    if (state.timer?.id === id) { state.timer = null; syncNativeTimer(); }
    state.tasks.splice(index, 1); closeEdit(); save(); render();
    showToast('已删除待办', () => { state.tasks.splice(Math.min(index, state.tasks.length), 0, task); save(); render(); });
  }
  // Swipe a row right to finish it, left to delete it (undo in the toast). Vertical scrolling is untouched.
  const SWIPE_ARM = 84;
  let swipe = null, swallowClick = false;
  function endSwipe(commit) {
    if (!swipe) return;
    const { row, dx, armed } = swipe;
    swipe = null;
    row.classList.remove('swiping');
    if (commit && armed) {
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
      row.style.removeProperty('--dx'); delete row.dataset.swipe; row.classList.remove('armed');
      const id = row.dataset.taskId;
      if (dx > 0) complete(id, row.querySelector('.check-task'));
      else { haptic('done'); deleteTask(id); }
      return;
    }
    if (Math.abs(dx) > 6) { swallowClick = true; setTimeout(() => { swallowClick = false; }, 350); }
    row.classList.add('settling'); row.style.setProperty('--dx', '0px');
    setTimeout(() => { row.classList.remove('settling', 'armed'); delete row.dataset.swipe; row.style.removeProperty('--dx'); }, 220);
  }
  // Long press (or right click) on a task: quick actions without opening the editor.
  let pressTimer = null;
  const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
  function openQuickMenu(id) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    haptic();
    const today = dayKey(), running = state.timer?.id === id;
    const actions = [
      t.duration && !t.done ? ['timer', running ? (state.timer.endsAt ? 'pause' : 'play') : 'play', running ? (state.timer.endsAt ? '暂停计时' : '继续计时') : `开始计时 · ${durationText(t.duration)}`] : null,
      ['pin', 'pin', t.pinned ? '取消置顶' : '置顶'],
      t.repeat === 'none' && t.date !== addDays(today, 1) ? ['tomorrow', 'sunrise', '明天再做'] : null,
      t.repeat === 'none' && t.date && t.date > today ? ['today', 'sun', '改到今天'] : null,
      ['edit', 'pencil', '编辑'],
      ['delete', 'trash-2', '删除', 'danger']
    ].filter(Boolean);
    $('quick-title').textContent = t.title;
    $('quick-actions').innerHTML = actions.map(([key, ic, label, cls]) => `<button class="quick-action${cls ? ` ${cls}` : ''}" data-quick="${key}" data-id="${esc(id)}">${icon(ic)}<span>${label}</span></button>`).join('');
    $('quick-menu').showModal(); icons($('quick-menu'));
  }
  $('quick-actions').addEventListener('click', event => {
    const b = event.target.closest('[data-quick]');
    if (!b) return;
    const id = b.dataset.id, t = state.tasks.find(x => x.id === id);
    $('quick-menu').close();
    if (!t) return;
    const before = { date: t.date, pinned: t.pinned };
    switch (b.dataset.quick) {
      case 'timer': startTimer(id); break;
      case 'pin': t.pinned = !t.pinned; save(); render(); showToast(t.pinned ? '已置顶' : '已取消置顶'); break;
      case 'tomorrow': t.date = addDays(dayKey(), 1); save(); render(); showToast('已移到明天', () => { t.date = before.date; save(); render(); }); break;
      case 'today': t.date = ''; save(); render(); showToast('已改到今天', () => { t.date = before.date; save(); render(); }); break;
      case 'edit': openEdit(id); break;
      case 'delete': deleteTask(id); break;
    }
  });
  document.addEventListener('contextmenu', event => {
    const row = event.target.closest('#task-list .task-row, #later-list .task-row');
    if (!row || LOCK_MODE) return;
    event.preventDefault(); cancelPress(); openQuickMenu(row.dataset.taskId);
  });
  // Long press lifts a row in today's list: drag to reorder (drag to the top to pin), or let go to get the menu.
  let drag = null;
  function liftRow(row, y, pointer) {
    swipe = null; swallowClick = true;
    haptic();
    const rows = [...$('task-list').querySelectorAll('.task-row')];
    drag = { row, id: row.dataset.taskId, y, pointer, dy: 0, moved: false, rows, from: rows.indexOf(row), to: rows.indexOf(row), h: row.offsetHeight };
    row.classList.add('lifted');
  }
  function moveDrag(y) {
    const d = drag; d.dy = y - d.y;
    if (Math.abs(d.dy) > 6) d.moved = true;
    d.row.style.transform = `translateY(${d.dy}px) scale(1.02)`;
    const center = d.row.offsetTop + d.h / 2 + d.dy;
    let to = 0;
    d.rows.forEach((r, i) => { if (r !== d.row && r.offsetTop + r.offsetHeight / 2 < center) to++; });
    if (to !== d.to) { d.to = to; haptic(); }
    d.rows.forEach((r, i) => {
      if (r === d.row) return;
      const shift = d.from < d.to ? (i > d.from && i <= d.to ? -d.h : 0) : (i >= d.to && i < d.from ? d.h : 0);
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }
  function endDrag(cancelled) {
    const d = drag; drag = null;
    if (!d) return;
    setTimeout(() => { swallowClick = false; }, 400);
    d.rows.forEach(r => { r.style.transform = ''; r.classList.remove('lifted'); });
    if (cancelled) return;
    if (!d.moved) { openQuickMenu(d.id); return; }
    if (d.to === d.from) return;
    const ids = d.rows.map(r => r.dataset.taskId);
    ids.splice(d.to, 0, ids.splice(d.from, 1)[0]);
    const task = state.tasks.find(t => t.id === d.id);
    // Dropped among the pinned rows → pinned; dragged below them → unpinned.
    const pinnedOthers = ids.filter(id => id !== d.id && state.tasks.find(t => t.id === id)?.pinned).length;
    if (task && pinnedOthers) task.pinned = d.to < pinnedOthers;
    // Put the visible tasks back into the slots they occupy in the full list, in the new order.
    const slots = state.tasks.map((t, i) => ids.includes(t.id) ? i : -1).filter(i => i >= 0);
    const moved = ids.map(id => state.tasks.find(t => t.id === id));
    slots.forEach((slot, k) => { state.tasks[slot] = moved[k]; });
    save(); render(); showToast('已调整顺序');
  }
  document.addEventListener('touchmove', event => { if (drag) event.preventDefault(); }, { passive: false });
  document.addEventListener('pointerdown', event => {
    const row = event.target.closest('#task-list .task-row, #later-list .task-row');
    if (!row || event.button !== 0 || completing.has(row.dataset.taskId) || LOCK_MODE) return;
    swipe = { row, x: event.clientX, y: event.clientY, dx: 0, horizontal: null, armed: false, pointer: event.pointerId };
    cancelPress();
    const y = event.clientY, pointer = event.pointerId, today = !!row.closest('#task-list');
    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (!swipe || swipe.horizontal) return;
      if (today) liftRow(row, y, pointer);
      else { swipe = null; swallowClick = true; setTimeout(() => { swallowClick = false; }, 600); openQuickMenu(row.dataset.taskId); }
    }, 450);
  });
  document.addEventListener('pointermove', event => { if (drag && event.pointerId === drag.pointer) moveDrag(event.clientY); });
  document.addEventListener('pointerup', event => { cancelPress(); if (drag && event.pointerId === drag.pointer) endDrag(false); });
  document.addEventListener('pointercancel', () => { cancelPress(); if (drag) endDrag(true); });
  document.addEventListener('pointermove', event => {
    if (!swipe || event.pointerId !== swipe.pointer) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) cancelPress();
    if (swipe.horizontal === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      swipe.horizontal = Math.abs(dx) > Math.abs(dy) * 1.3;
      if (!swipe.horizontal) { swipe = null; return; }
      swipe.row.classList.add('swiping');
      try { swipe.row.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    }
    const limit = swipe.row.clientWidth * .6;
    swipe.dx = Math.max(-limit, Math.min(limit, dx));
    swipe.row.dataset.swipe = swipe.dx > 0 ? 'done' : 'delete';
    swipe.row.style.setProperty('--dx', `${swipe.dx}px`);
    const armed = Math.abs(swipe.dx) >= SWIPE_ARM;
    if (armed !== swipe.armed) { swipe.armed = armed; swipe.row.classList.toggle('armed', armed); if (armed) haptic(); }
  });
  document.addEventListener('pointerup', event => { if (swipe && event.pointerId === swipe.pointer) endSwipe(swipe.horizontal === true); });
  document.addEventListener('pointercancel', () => endSwipe(false));
  document.addEventListener('click', event => { if (swallowClick && event.target.closest('.task-row')) { event.stopPropagation(); event.preventDefault(); } }, true);

  /* ---------- 1.49 说一句就添加 ----------
     添加框里的话筒：安卓 App 用手机自带的语音识别（小爱/讯飞/Google，装了哪个用哪个）；浏览器支持的用浏览器的；
     都没有时提示用输入法上的话筒键（搜狗、讯飞、百度、苹果键盘都有）。
     一句话里说了几件事——「明天三点开会，然后给妈妈打电话」——会拆成几件分别添加，日期时间各认各的。 */
  /** 「…然后…」「…还有…」「…另外…」「…。…」「…；…」 → several tasks; a plain comma is not a split (「明天下午三点，去医院」 is one thing). */
  function splitSpoken(text) {
    const parts = String(text || '').replace(/[。.!！?？]+$/, '')
      .split(/\s*(?:[，,]?\s*(?:然后|还有|另外|以及|接着)\s*[，,]?|[。；;!！?？\n]+)\s*/)
      .map(s => s.replace(/^[，,、\s]+|[，,、\s]+$/g, '').trim()).filter(s => s.length >= 2);
    return parts.length ? parts.slice(0, 10) : [String(text || '').trim()].filter(Boolean);
  }
  function addSpoken(text) {
    const parts = splitSpoken(text);
    if (!parts.length) { showToast('没听清，再说一次试试'); return; }
    if (parts.length === 1) { $('task-input').value = parts[0].slice(0, 120); $('task-input').dispatchEvent(new Event('input')); $('task-input').focus(); return; }
    const before = state.tasks.length;
    for (const p of parts) { $('task-input').value = p.slice(0, 120); $('task-input').dispatchEvent(new Event('input')); $('add-form').requestSubmit(); }
    const added = state.tasks.slice(before);
    if (added.length) showToast(`已添加 ${added.length} 件：${added.map(t => t.title).join('、').slice(0, 40)}`, () => { const ids = new Set(added.map(t => t.id)); state.tasks = state.tasks.filter(t => !ids.has(t.id)); save(); render(); });
  }
  window.suisuiVoiceResult = text => { $('voice-button')?.classList.remove('is-listening'); if (text == null) { voiceTip(); return; } if (text) addSpoken(text); };
  function voiceTip() { showToast('点键盘上的话筒键说出来就行，说完点 ↑ 添加'); $('task-input').focus(); }
  let recognition = null;
  function startVoice() {
    haptic();
    if (window.SuiSuiAndroid?.voice) { if (!window.SuiSuiAndroid.voice()) voiceTip(); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { voiceTip(); return; }
    if (recognition) { recognition.stop(); return; }
    recognition = new SR(); recognition.lang = document.documentElement.lang === 'en' ? 'en-US' : 'zh-CN'; recognition.interimResults = false;
    const btn = $('voice-button'); btn.classList.add('is-listening');
    recognition.onresult = e => addSpoken(e.results[0]?.[0]?.transcript || '');
    recognition.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') voiceTip(); };
    recognition.onend = () => { btn.classList.remove('is-listening'); recognition = null; };
    try { recognition.start(); } catch { recognition = null; btn.classList.remove('is-listening'); voiceTip(); }
  }
  $('voice-button')?.addEventListener('click', startVoice);
  /* ---------- Events ---------- */
  document.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.view) setView(b.dataset.view);
    if (b.dataset.settingsPage) openSettingsPage(b.dataset.settingsPage);
    if (b.dataset.period) { review.period = b.dataset.period; review.offset = 0; renderReview(); }
    if (b.dataset.shift) { review.offset = Math.min(0, review.offset + Number(b.dataset.shift)); renderReview(); }
    if (b.dataset.reviewGroup) { review.group = b.dataset.reviewGroup; renderReview(); }
    if (b.dataset.editPanel) { editPanel = editPanel === b.dataset.editPanel ? '' : b.dataset.editPanel; renderEditSummary(); }
    if (b.dataset.subQuick) {
      const task = state.tasks.find(t => t.id === b.dataset.subQuick), sub = task?.subtasks?.find(x => x.id === b.dataset.subId);
      if (sub) { sub.done = !sub.done; haptic(); save(); render(); }
    }
    if (b.dataset.addGroup) { addGroupId = b.dataset.addGroup; renderAddChips(); icons($('add-form')); }
    if (b.dataset.addGroupNew) {
      addNaming = true; renderAddChips(); icons($('add-form'));
      $('add-group-name').focus();
    }
    if (b.dataset.addWhen) {
      $('task-when').value = addManual.when = b.dataset.addWhen; renderAddChips(); icons($('add-form'));
      if (b.dataset.addWhen === 'pick') { const d = $('task-date'); d.min = dayKey(); if (!d.value) d.value = addDays(dayKey(), 2); syncPickers(); try { d.showPicker(); } catch { d.focus(); } }
    }
    if (b.dataset.addRepeat) { $('task-repeat').value = addManual.repeat = b.dataset.addRepeat; renderAddChips(); icons($('add-form')); }
    if (b.dataset.addTime !== undefined) {
      addManual.customTime = b.dataset.addTime === 'custom';
      $('task-time').value = addManual.time = addManual.customTime ? ($('task-time-custom').value || '') : b.dataset.addTime;
      renderAddChips();
      if (addManual.customTime) { try { $('task-time-custom').showPicker(); } catch { $('task-time-custom').focus(); } }
    }
    if (b.dataset.editTime !== undefined) { $('edit-time').value = ''; syncPickers(); }
    if (b.dataset.addRing !== undefined) { $('task-ring').value = b.dataset.addRing; renderAddChips(); }
    if (b.dataset.addLead !== undefined) { $('task-lead').value = b.dataset.addLead; renderAddChips(); }
    if (b.dataset.editLead !== undefined) { $('edit-lead').value = b.dataset.editLead; const f = $('edit-form'); editChips(null, f.elements.group.value, f.elements.repeat.value); renderEditSummary(); }
    if (b.dataset.editRing !== undefined) { $('edit-ring').value = b.dataset.editRing; syncPickers(); }
    if (b.dataset.addDurring !== undefined) { $('task-durring').value = b.dataset.addDurring; durationChips('add', Number($('task-duration').value) || 0, $('task-duration-custom')); }
    if (b.dataset.editDurring !== undefined) { $('edit-durring').value = b.dataset.editDurring; durationChips('edit', Number($('edit-form').elements.duration.value) || 0, $('edit-duration-custom')); }
    if (b.dataset.addDuration) {
      customDuration.add = b.dataset.addDuration === 'custom';
      $('task-duration').value = customDuration.add ? String(readCustom($('task-duration-custom')) || 0) : b.dataset.addDuration;
      addManual.duration = Number($('task-duration').value) || 0; addManual.custom = customDuration.add;
      renderAddChips();
      if (customDuration.add) $('task-duration-custom').focus();
    }
    if (b.dataset.editDuration) {
      const form = $('edit-form');
      customDuration.edit = b.dataset.editDuration === 'custom';
      form.elements.duration.value = customDuration.edit ? String(readCustom($('edit-duration-custom')) || 0) : b.dataset.editDuration;
      durationChips('edit', Number(form.elements.duration.value) || 0, $('edit-duration-custom'));
      if (customDuration.edit) $('edit-duration-custom').focus();
    }
    if (b.dataset.editGroup || b.dataset.editRepeat || b.dataset.editWhen) {
      const form = $('edit-form'), task = state.tasks.find(t => t.id === form.dataset.editId);
      if (b.dataset.editWhen) $('edit-date').value = b.dataset.editWhen === 'tomorrow' ? addDays(dayKey(), 1) : '';
      editChips(task, b.dataset.editGroup || form.elements.group.value, b.dataset.editRepeat || form.elements.repeat.value);
    }
    if (b.dataset.filter) { filter = b.dataset.filter; editing = null; render(); }
    if (b.dataset.font) { state.settings.font = b.dataset.font; save(); applySettings(); }
    if (b.dataset.font) { state.settings.font = b.dataset.font; save(); applySettings(); }
    if (b.dataset.density) { state.settings.density = b.dataset.density; save(); applySettings(); }
    if (b.dataset.wallpaper) { state.settings.wallpaper = b.dataset.wallpaper; state.settings.wallpaperPicked = true; save(); applySettings(); icons($('wallpaper-library')); }
    if (b.dataset.material) { state.settings.cardMaterial = b.dataset.material; save(); applyCardAppearance(); applySettings(); }
    if (b.dataset.widgetStyle) { state.settings.widgetStyle = b.dataset.widgetStyle; save(); applySettings(); showToast('桌面小组件颜色已更新'); }
    if (b.dataset.cardText) { state.settings.cardText = b.dataset.cardText; save(); applyCardAppearance(); }
    if (b.dataset.cardColor) { state.settings.cardColor = b.dataset.cardColor; save(); applySettings(); }
    if (b.dataset.uiStyle) {
      const st = state.settings, next = b.dataset.uiStyle;
      // 夜光 comes with its own 荧光; leaving it gives 墨黑 back. Other colours are kept as chosen.
      if (next === 'night' && st.accent === 'ink') st.accent = 'lime';
      if (next !== 'night' && st.accent === 'lime') st.accent = 'ink';
      st.uiStyle = next; save(); applySettings(); render();
    }
    if (b.dataset.themePreset) {
      const { name, ...values } = THEMES[b.dataset.themePreset];
      Object.assign(state.settings, values); save(); applySettings(); showToast(`锁屏卡片已换成“${name}”`);
    }
    if (b.dataset.groupColor) { const g = state.groups.find(x => x.id === b.dataset.groupId); if (g) { g.color = b.dataset.groupColor; save(); render(); } }
    if (b.dataset.groupDelete) deleteGroup(b.dataset.groupDelete);
    if (b.dataset.groupIconPick) { iconPicking = iconPicking === b.dataset.groupIconPick ? '' : b.dataset.groupIconPick; renderGroupSettings(); icons($('group-list')); }
    if (b.dataset.groupToggle) {
      editingGroup = editingGroup === b.dataset.groupToggle ? '' : b.dataset.groupToggle;
      document.querySelectorAll('.group-row').forEach(r => { const on = r.dataset.groupId === editingGroup; r.classList.toggle('is-open', on); r.querySelector('.group-head').setAttribute('aria-expanded', String(on)); });
    }
    if (b.dataset.groupIcon !== undefined && b.dataset.groupId) { const g = state.groups.find(x => x.id === b.dataset.groupId); if (g) { g.icon = b.dataset.groupIcon; iconPicking = ''; save(); render(); renderGroupSettings(); icons($('group-list')); } }
    const id = b.dataset.id, task = state.tasks.find(t => t.id === id);
    switch (b.dataset.action) {
      case 'complete': complete(id, b); break;
      case 'pin': if (task) { task.pinned = !task.pinned; save(); render(); } break;
      case 'edit': openEdit(id); break;
      case 'timer': startTimer(id); break;
      case 'first-add': openAdd(); break;
      case 'timer-stop': stopTimer(); break;
      case 'cancel-edit': closeEdit(); break;
      case 'restore': if (task) { unmarkDone(task); save(); render(); const restored = [...$('activity-list').querySelectorAll('button')].find(el => el.dataset.id === id); if (b.classList.contains('lock-task')) restored?.focus({ preventScroll: true }); showToast('已恢复到待完成'); } break;
      case 'delete': deleteTask(id); break;
      case 'unarchive': {
        const index = state.archive.findIndex(t => t.id === id);
        if (index < 0) break;
        const [item] = state.archive.splice(index, 1);
        const { archivedAt, ...restored } = item;
        if (state.tasks.some(t => t.id === restored.id)) restored.id = newId();
        state.tasks.push({ ...restored, done: false, completedAt: 0, date: '' });
        save(); render(); showToast('已放回今天');
        break;
      }
    }
  });
  function chosenDate() {
    const when = $('task-when').value;
    if (when === 'tomorrow') return addDays(dayKey(), 1);
    if (when === 'pick') return isDayKey($('task-date').value) ? $('task-date').value : null;
    return '';
  }
  $('add-form').addEventListener('submit', event => {
    event.preventDefault();
    const parsed = applyQuickParse();
    const title = (parsed.title || $('task-input').value).trim();
    if (!title) { $('form-error').textContent = '请先写下待办内容。'; return; }
    const date = chosenDate();
    if (date === null) { $('form-error').textContent = '请选择一个日期。'; return; }
    const repeat = repeats[$('task-repeat').value] ? $('task-repeat').value : 'none';
    const task = normalizeTask({ id: newId(), title, group: addGroupId, duration: Number($('task-duration').value) || 0, time: $('task-time').value, ring: $('task-ring').value === '1', durRing: $('task-durring').value === '1', repeat, repeatDay: quickRepeatDay ?? weekday(date || dayKey()), date: repeat === 'none' ? date : '', lead: Number($('task-lead').value) || 0, createdAt: Date.now() });
    state.tasks.push(task);
    if (filter !== 'all' && filter !== task.group) filter = 'all';
    $('task-input').value = ''; $('form-error').textContent = '';
    // Back to the defaults for the next one; the group stays (people add several to one group).
    $('task-when').value = 'today'; $('task-repeat').value = 'none'; $('task-date').value = '';
    $('task-duration').value = '0'; $('task-duration-custom').value = ''; customDuration.add = false;
    Object.assign(addManual, { when: 'today', date: '', repeat: 'none', duration: 0, custom: false, time: '', customTime: false }); quickRepeatDay = null; quickOff = false;
    $('task-time').value = ''; $('task-time-custom').value = ''; $('task-ring').value = '0'; $('task-durring').value = '0'; $('task-lead').value = '0';
    $('parse-hint').hidden = true; addPanel = '';
    save(); render(); $('task-input').focus();
    window.dispatchEvent(new Event('suisui:added'));
    const added = document.querySelector(`.task-row[data-task-id="${CSS.escape(task.id)}"]`);
    if (added && state.settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) window.anime.animate(added, { opacity: [0, 1], y: [-10, 0], duration: 360, ease: 'outCubic' });
    showToast(dueToday(task) ? '待办已添加' : `已添加到“以后”：${repeat === 'none' ? dateLabel(task.date) : repeatLabel(task)}`);
    requestPersistence();
  });
  function onEditSubmit(event) {
    event.preventDefault();
    const task = state.tasks.find(t => t.id === event.target.dataset.editId);
    const data = new FormData(event.target), title = String(data.get('title')).trim();
    if (!task || !title) return;
    const repeat = repeats[data.get('repeat')] ? data.get('repeat') : 'none';
    const date = isDayKey(data.get('date')) ? data.get('date') : '';
    task.title = title.slice(0, 120);
    task.pinned = data.get('pinned') === 'on';
    task.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.get('time'))) ? String(data.get('time')) : '';
    task.ring = !!task.time && data.get('ring') === '1';
    task.note = String(data.get('note') || '').slice(0, 2000);
    const duration = Math.round(Number(data.get('duration')) || 0);
    task.duration = duration > 0 && duration <= 600 ? duration : 0;
    task.durRing = !!task.duration && data.get('durRing') === '1';
    if (state.timer?.id === task.id && !task.duration) { settleTimer(false); }
    task.group = groupOf(data.get('group')).id;
    if (repeat === 'weekly' && task.repeat !== 'weekly') task.repeatDay = weekday(date || dayKey());
    task.repeat = repeat;
    task.date = repeat === 'none' ? date : '';
    task.lead = repeat === 'none' && task.date > dayKey() ? Math.min(60, Math.max(0, Math.round(Number(data.get('lead')) || 0))) : 0;
    if (repeat !== 'weekly') task.repeatDay = null;
    closeEdit();
    save(); render(); showToast(dueToday(task) ? '已保存修改' : `已保存，${task.repeat === 'none' ? dateLabel(task.date) : repeatLabel(task)}出现`);
  }
  $('edit-form').addEventListener('submit', onEditSubmit);
  $('edit-subtasks').addEventListener('click', event => {
    const task = editingTask(); if (!task) return;
    const toggle = event.target.closest('[data-sub-toggle]'), del = event.target.closest('[data-sub-delete]');
    if (toggle) { const s = task.subtasks.find(x => x.id === toggle.dataset.subToggle); if (s) { s.done = !s.done; haptic(); } }
    else if (del) task.subtasks = task.subtasks.filter(x => x.id !== del.dataset.subDelete);
    else return;
    renderSubtasks(task); save(); render();
  });
  $('subtask-input').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    const task = editingTask(), title = $('subtask-input').value.trim();
    if (!task || !title || task.subtasks.length >= 30) return;
    task.subtasks.push({ id: newId('s'), title: title.slice(0, 120), done: false });
    $('subtask-input').value = '';
    renderSubtasks(task); save(); render();
  });
  $('edit-note').addEventListener('input', () => { const task = editingTask(); if (task) { task.note = $('edit-note').value.slice(0, 2000); clearTimeout(window.__noteTimer); window.__noteTimer = setTimeout(() => { save(); render(); }, 500); } });
  $('task-duration-custom').addEventListener('input', () => { $('task-duration').value = String(readCustom($('task-duration-custom'))); addManual.duration = Number($('task-duration').value) || 0; });
  $('task-date').addEventListener('change', () => { addManual.date = $('task-date').value; });
  $('task-time-custom').addEventListener('change', () => { $('task-time').value = addManual.time = $('task-time-custom').value; });
  $('task-input').addEventListener('input', () => { if (!$('task-input').value.trim()) quickOff = false; applyQuickParse(); });
  $('parse-hint').addEventListener('click', event => { if (event.target.closest('#parse-off')) { quickOff = true; applyQuickParse(); $('task-input').focus(); } });
  $('edit-duration-custom').addEventListener('input', () => { $('edit-form').elements.duration.value = String(readCustom($('edit-duration-custom'))); });
  $('edit-sheet').addEventListener('close', () => { editing = null; });
  $('edit-date').addEventListener('change', () => { const f = $('edit-form'); editChips(null, f.elements.group.value, f.elements.repeat.value); });
  $('group-list').addEventListener('change', event => {
    const emoji = event.target.closest('.group-emoji');
    if (emoji) {
      const g = state.groups.find(x => x.id === emoji.dataset.groupId);
      if (g) { g.emoji = Array.from(emoji.value.trim()).slice(0, 2).join(''); save(); render(); }
      return;
    }
    const input = event.target.closest('.group-name');
    if (!input) return;
    const g = state.groups.find(x => x.id === input.dataset.groupId);
    const name = input.value.trim().slice(0, 12);
    if (!g) return;
    if (!name) { input.value = g.name; return; }
    g.name = name; input.blur(); save(); render();
  });
  /* 1.29: the group tabs on the home page (全部 / 工作 / 生活 …) reorder the same way: long-press a group tab and drag
     it left or right. 全部 and 重复 stay where they are. */
  (() => {
    const bar = $('filter-tabs');
    let timer = 0, drag = null, swallow = false;
    const tabs = () => [...bar.querySelectorAll('button[data-filter]')].filter(b => state.groups.some(g => g.id === b.dataset.filter));
    bar.addEventListener('pointerdown', event => {
      const tab = event.target.closest('button[data-filter]');
      if (!tab || !tabs().includes(tab) || event.button > 0 || state.groups.length < 2) return;
      const x0 = event.clientX, y0 = event.clientY, pid = event.pointerId;
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = 0;
        const r = tab.getBoundingClientRect();
        drag = { tab, pid, x0, left: r.left, w: r.width };
        tab.classList.add('is-dragging'); bar.classList.add('is-sorting');
        try { tab.setPointerCapture(pid); } catch { /* ignore */ }
        try { navigator.vibrate?.(15); } catch { /* ignore */ }
      }, 380);
      const early = e => { if (!drag && (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8)) { clearTimeout(timer); timer = 0; bar.removeEventListener('pointermove', early); } };
      bar.addEventListener('pointermove', early);
    });
    bar.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pid) return;
      event.preventDefault();
      const all = tabs(), i = all.indexOf(drag.tab), dx = event.clientX - drag.x0;
      drag.tab.style.transform = `translateX(${dx}px)`;
      const mid = drag.left + dx + drag.w / 2, centre = el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
      const next = all[i + 1], prev = all[i - 1];
      if (next && mid > centre(next)) { const w = next.getBoundingClientRect().width + parseFloat(getComputedStyle(bar).columnGap || getComputedStyle(bar).gap || 0); bar.insertBefore(next, drag.tab); drag.x0 += w; drag.left += w; }
      else if (prev && mid < centre(prev)) { const w = prev.getBoundingClientRect().width + parseFloat(getComputedStyle(bar).columnGap || getComputedStyle(bar).gap || 0); bar.insertBefore(drag.tab, prev); drag.x0 -= w; drag.left -= w; }
      else return;
      drag.tab.style.transform = `translateX(${event.clientX - drag.x0}px)`;
    }, { passive: false });
    bar.addEventListener('touchmove', event => { if (drag) event.preventDefault(); }, { passive: false });
    const end = () => {
      clearTimeout(timer); timer = 0;
      if (!drag) return;
      drag.tab.classList.remove('is-dragging'); bar.classList.remove('is-sorting'); drag.tab.style.transform = '';
      const order = tabs().map(b => b.dataset.filter), before = state.groups.map(g => g.id).join();
      state.groups.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      drag = null; swallow = true; setTimeout(() => { swallow = false; }, 250);
      if (state.groups.map(g => g.id).join() !== before) { save(); render(); showToast('分组顺序已更新'); }
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('click', event => { if (swallow) { event.stopImmediatePropagation(); event.preventDefault(); swallow = false; } }, true);
    bar.addEventListener('contextmenu', event => { if (event.target.closest('button[data-filter]')) event.preventDefault(); });
  })();
  /* 1.25: long-press a group and drag it to a new place (users had to delete and re-create groups to reorder them,
     losing their daily repeating to-dos). The order is state.groups, which the list, chips and lock cards all follow. */
  (() => {
    const list = $('group-list');
    let timer = 0, drag = null, swallowClick = false;
    const rows = () => [...list.querySelectorAll('.group-row')];
    const cancel = () => { clearTimeout(timer); timer = 0; };
    list.addEventListener('pointerdown', event => {
      const head = event.target.closest('.group-head');
      if (!head || event.button > 0 || state.groups.length < 2) return;
      const row = head.closest('.group-row'), y0 = event.clientY, pid = event.pointerId;
      cancel();
      timer = setTimeout(() => {
        timer = 0;
        const r = row.getBoundingClientRect();
        drag = { row, id: row.dataset.groupId, pid, y0, top: r.top, h: r.height, moved: false };
        row.classList.add('is-dragging'); list.classList.add('is-sorting');
        try { head.setPointerCapture(pid); } catch { /* ignore */ }
        try { navigator.vibrate?.(15); } catch { /* ignore */ }
      }, 380);
      const early = e => { if (!drag && Math.abs(e.clientY - y0) > 8) { cancel(); list.removeEventListener('pointermove', early); } };
      list.addEventListener('pointermove', early);
    });
    list.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pid) return;
      event.preventDefault();
      const dy = event.clientY - drag.y0; drag.moved = drag.moved || Math.abs(dy) > 4;
      drag.row.style.transform = `translateY(${dy}px)`;
      // swap with a neighbour once the dragged row's middle passes the neighbour's middle
      const mid = drag.top + dy + drag.h / 2, all = rows(), i = all.indexOf(drag.row);
      const prev = all[i - 1], next = all[i + 1];
      const centre = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
      if (next && mid > centre(next)) { const shift = next.getBoundingClientRect().height + 0; list.insertBefore(next, drag.row); drag.y0 += shift; drag.top += shift; drag.row.style.transform = `translateY(${event.clientY - drag.y0}px)`; }
      else if (prev && mid < centre(prev)) { const shift = prev.getBoundingClientRect().height + 0; list.insertBefore(drag.row, prev); drag.y0 -= shift; drag.top -= shift; drag.row.style.transform = `translateY(${event.clientY - drag.y0}px)`; }
    }, { passive: false });
    const end = () => {
      cancel();
      if (!drag) return;
      const { row } = drag;
      row.classList.remove('is-dragging'); list.classList.remove('is-sorting'); row.style.transform = '';
      const order = rows().map(r => r.dataset.groupId);
      const before = state.groups.map(g => g.id).join();
      state.groups.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      swallowClick = true; setTimeout(() => { swallowClick = false; }, 250);
      drag = null;
      if (state.groups.map(g => g.id).join() !== before) { save(); render(); showToast('分组顺序已更新'); }
    };
    // touch-action is fixed when the finger lands, so stop the page from scrolling while a group is held
    list.addEventListener('touchmove', event => { if (drag) event.preventDefault(); }, { passive: false });
    list.addEventListener('pointerup', end);
    list.addEventListener('pointercancel', end);
    // a long press must not also open the group's editor or bring up the context menu
    list.addEventListener('click', event => { if (swallowClick) { event.stopImmediatePropagation(); event.preventDefault(); swallowClick = false; } }, true);
    list.addEventListener('contextmenu', event => { if (event.target.closest('.group-head')) event.preventDefault(); });
  })();
  $('group-list').addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.matches('.group-name')) event.target.blur(); });
  $('group-list').addEventListener('focusout', event => { if (event.target.matches('.group-name')) setTimeout(renderGroupSettings, 0); });
  $('add-group').addEventListener('click', addGroup);
  $('undo-button').addEventListener('click', () => { const action = undoAction; hideToast(); action?.(); });
  $('close-toast').addEventListener('click', hideToast);
  ['see-all', 'preview-list-button'].forEach(id => $(id).addEventListener('click', () => setView('tasks')));
  $('fab-add').addEventListener('click', openAdd);
  $('focus-toggle').addEventListener('click', () => state.timer && startTimer(state.timer.id));
  $('focus-stop').addEventListener('click', stopTimer);
  $('focus-done').addEventListener('click', () => {
    const id = state.timer?.id, task = state.tasks.find(t => t.id === id);
    if (!task) return;
    const button = document.querySelector(`.task-row[data-task-id="${CSS.escape(id)}"] .check-task`) || document.querySelector(`.lock-task[data-id="${CSS.escape(id)}"]`);
    if (button) complete(id, button); else { markDone(task); save(); render(); showToast('已完成一项待办', () => { unmarkDone(task); save(); render(); }); }
  });
  $('open-review').addEventListener('click', () => setView('review'));
  $('open-search').addEventListener('click', openSearch);
  $('search-cancel').addEventListener('click', closeSearch);
  $('search-input').addEventListener('input', renderSearch);
  $('review-back').addEventListener('click', () => setView('tasks'));
  $('review-export').addEventListener('click', exportPoster);
  $('poster-save').addEventListener('click', savePoster);
  $('close-poster').addEventListener('click', () => $('poster-dialog').close());
  $('tips-close').addEventListener('click', () => { state.settings.tipsSeen = true; save(); render(); });
  darkScheme.addEventListener?.('change', applySettings);
  $('add-backdrop').addEventListener('click', closeAdd);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeAdd(); });
  // Swipe the sheet down to close it.
  let sheetStart = null;
  $('add-form').addEventListener('touchstart', event => { sheetStart = event.target.closest('.sheet-grip, .add-input-line') ? event.touches[0].clientY : null; }, { passive: true });
  $('add-form').addEventListener('touchend', event => { if (sheetStart !== null && event.changedTouches[0].clientY - sheetStart > 60) closeAdd(); sheetStart = null; });
  $('settings-back').addEventListener('click', () => openSettingsPage('index'));
  const openAbout = () => $('about-dialog').showModal();
  $('about-button').addEventListener('click', openAbout);
  $('about-row').addEventListener('click', openAbout);
  $('home-hero').addEventListener('click', () => openSettingsPage('look'));
  document.querySelectorAll('[name="lang"]').forEach(input => input.addEventListener('change', () => { state.settings.lang = input.value; save(); location.reload(); }));
  $('close-about').addEventListener('click', () => $('about-dialog').close());
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog && (event.offsetX < 0 || event.offsetY < 0 || event.offsetX > dialog.offsetWidth || event.offsetY > dialog.offsetHeight)) dialog.close(); }));
  document.querySelectorAll('[name="accent"]').forEach(input => input.addEventListener('change', () => { state.settings.accent = input.value; save(); applySettings(); }));
  $('text-size').addEventListener('input', () => { state.settings.textSize = Number($('text-size').value); save(); applySettings(); });
  $('motion-toggle').addEventListener('change', () => { state.settings.motion = $('motion-toggle').checked; save(); applySettings(); });
  $('intensity').addEventListener('input', () => { state.settings.intensity = Number($('intensity').value); save(); applySettings(); });
  $('card-color').addEventListener('input', () => { state.settings.cardColor = $('card-color').value; applyCardAppearance(); save(); });
  $('card-transparency').addEventListener('input', () => { state.settings.cardTransparency = Number($('card-transparency').value); applyCardAppearance(); save(); });

  $('archive-toggle').addEventListener('change', () => { state.settings.autoArchive = $('archive-toggle').checked; save(); });
  // Reminders are silent by default; this rings with the phone's ringtone (the native apps re-plan on save)
  $('privacy-toggle').addEventListener('change', () => { state.settings.lockPrivacy = $('privacy-toggle').checked; lastNotified = ''; save(); renderPreview(); icons(); showToast(state.settings.lockPrivacy ? '锁屏上只显示数量，解锁后才能看到内容' : '锁屏上会显示待办内容'); });
  $('notify-toggle').addEventListener('change', () => enableLockNotify($('notify-toggle').checked));
  if (IOS_APP) {
    $('live-toggle').addEventListener('change', () => {
      const on = $('live-toggle').checked;
      try { IOS_APP.liveActivity(on); } catch { /* ignore */ }
      showToast(on ? '已在锁屏显示今天的待办' : '已从锁屏移除');
    });
    $('ios-notify-button').addEventListener('click', () => { try { IOS_APP.requestNotifications(); } catch { /* ignore */ } });
    $('open-ios-setup').addEventListener('click', openIOSSetup);
    $('close-ios-setup').addEventListener('click', () => { state.settings.iosSetupSeen = true; save(); $('ios-setup').close(); });
    $('finish-ios-setup').addEventListener('click', () => { state.settings.iosSetupSeen = true; save(); $('ios-setup').close(); showToast(pending().length ? '好了，锁上手机看看' : '好了，加一件待办后锁上手机看看'); });
    $('ios-setup').addEventListener('click', event => {
      const step = event.target.closest('[data-ios-setup]')?.dataset.iosSetup; if (!step) return;
      const st = iosStatus();
      try {
        if (step === 'notify') IOS_APP.requestNotifications();
        if (step === 'live') { if (st.liveAllowed === false) IOS_APP.openSettings?.(); else IOS_APP.liveActivity(true); }
      } catch { /* ignore */ }
    });
  } else document.getElementById('open-ios-setup')?.remove();
  if (ANDROID) {
    $('lockscreen-toggle').addEventListener('change', () => {
      state.settings.lockScreen = $('lockscreen-toggle').checked; save(); renderAndroidLock();
      if (state.settings.lockScreen) { const p = androidPermissions(); if (!p.overlay || !p.notifications) openAndroidSetup(); else showToast('已开启锁屏显示，熄屏后再亮屏看看'); }
      else showToast('已关闭锁屏显示');
    });
    $('open-android-setup').addEventListener('click', openAndroidSetup);
    $('close-android-setup').addEventListener('click', () => $('android-setup').close());
    $('finish-android-setup').addEventListener('click', () => { state.settings.androidSetupSeen = true; save(); $('android-setup').close(); showToast('设置好了，熄屏后再亮屏看看'); });
    $('android-setup').addEventListener('click', event => {
      const btn = event.target.closest('[data-setup]'), step = btn?.dataset.setup;
      try {
        if (btn?.dataset.confirm) { confirmStep(btn.dataset.confirm); return; }
        if (btn?.dataset.unconfirm) { unconfirmStep(btn.dataset.unconfirm); return; }
        if (step === 'walk') nextSystemItem();
        else if (['notify', 'overlay', 'battery', 'fullscreen', 'brand', 'autostart'].includes(step)) openReq(step);
        if (step === 'widget') pinWidget();
      } catch { /* ignore */ }
    });
    window.suisuiAndroidResume = () => { try { checkLockKilled(androidPermissions()); } catch { /* ignore */ } renderNotifySetting(); continueSetupChains(); if ($('android-setup').open) renderAndroidLock(); save(); };
  }
  window.suisuiAndroidPermission = granted => { renderNotifySetting(); if (!granted && state.settings.lockNotify) showToast('没有通知权限，锁屏卡片无法显示'); };
  window.suisuiExportDone = ok => showToast(ok ? '已导出待办备份' : '没有导出');
  $('notify-test').addEventListener('click', () => {
    if (ANDROID) { try { ANDROID.openNotificationSettings(); } catch { /* ignore */ } return; }
    updateLockNotification(true); showToast(pending().length ? '已刷新锁屏通知，锁屏即可看到' : '全部完成，没有需要提醒的事项');
  });
  $('reset-settings').addEventListener('click', () => {
    const { autoArchive, lockNotify, lockScreen, lockPrivacy, installDismissed, androidSetupSeen, iosSetupSeen, tipsSeen } = state.settings;
    state.settings = { ...defaults, autoArchive, lockNotify, lockScreen, lockPrivacy, installDismissed, androidSetupSeen, iosSetupSeen, tipsSeen }; save(); applySettings(); showToast('已恢复默认外观');
  });
  $('wallpaper-file').addEventListener('change', event => {
    const file = event.target.files[0];
    if (!file) return;
    $('wallpaper-error').textContent = '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) { $('wallpaper-error').textContent = '请选择 3MB 以内的 JPG、PNG 或 WebP 图片。'; return; }
    const reader = new FileReader();
    reader.onload = () => { state.settings.photo = reader.result; state.settings.wallpaper = 'custom'; state.settings.wallpaperPicked = true; save(); applySettings(); if (!photoOK) $('wallpaper-error').textContent = '图片太大，本机存储放不下，请换一张小一些的照片。'; };
    reader.onerror = () => { $('wallpaper-error').textContent = '未能读取这张图片，请重新选择。'; };
    reader.readAsDataURL(file);
    event.target.value = '';
  });
  $('reset-button').hidden = !DEMO || !!SHOWCASE; // sample list only in demo/test builds
  $('reset-button').addEventListener('click', () => {
    const previous = structuredClone({ tasks: state.tasks, groups: state.groups });
    state.tasks = examples(); state.groups = structuredClone(DEFAULT_GROUPS); closeEdit(); filter = 'all'; save(); render();
    showToast('已恢复示例清单', () => { state.tasks = previous.tasks; state.groups = previous.groups; save(); render(); });
  });
  $('clear-done').addEventListener('click', moveDoneToArchive);
  // 外观 has two tabs: App 界面 / 锁屏卡片. (Automated checks can show both at once with SUISUI_LOOK_ALL.)
  const lookPage = document.querySelector('.settings-page[data-page=look]');
  function setLookTab(tab) {
    lookPage.dataset.tab = window.SUISUI_LOOK_ALL ? 'all' : tab;
    document.querySelectorAll('[data-look-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lookTab === tab)));
    $('settings-scroll').scrollTop = 0;
  }
  document.querySelectorAll('[data-look-tab]').forEach(b => b.addEventListener('click', () => setLookTab(b.dataset.lookTab)));
  setLookTab('app');
  $('export-button').addEventListener('click', exportBackup);
  $('import-button').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', event => { openImport(event.target.files[0]); event.target.value = ''; });
  $('import-merge').addEventListener('click', () => applyImport('merge'));
  $('import-replace').addEventListener('click', () => applyImport('replace'));
  $('import-cancel').addEventListener('click', () => { pendingImport = null; $('import-dialog').close(); });
  $('install-howto').addEventListener('click', () => $('install-dialog').showModal());
  $('install-native').addEventListener('click', async () => { const prompt = installPrompt; installPrompt = null; renderInstallBanner(); try { await prompt?.prompt(); } catch { /* dismissed */ } });
  $('install-later').addEventListener('click', () => { state.settings.installDismissed = true; save(); renderInstallBanner(); });
  $('close-install').addEventListener('click', () => $('install-dialog').close());
  $('settings-install').addEventListener('click', () => $('install-dialog').showModal());
  if (NATIVE) { $('settings-install').hidden = true; document.querySelector('.links-row a[href="iphone.html"]')?.remove(); }
  if (IOS_APP) document.documentElement.classList.add('ios-app');
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; renderInstallBanner(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; renderInstallBanner(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') updateLockNotification();
    else { clock(); renderNotifySetting(); }
  });
  window.addEventListener('pagehide', () => updateLockNotification());
  // 丙午年九月廿六: the Chinese calendar date for the lock screen, when the browser knows it.
  function lunar(date) {
    try {
      const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { year: 'numeric', month: 'long', day: 'numeric' }).formatToParts(date);
      const get = type => parts.find(p => p.type === type)?.value || '';
      const d = Number(get('day')), month = get('month'), year = get('yearName');
      if (!d || !month) return '';
      const n = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
      const day = d <= 10 ? `初${n[d]}` : d < 20 ? `十${n[d - 10]}` : d === 20 ? '二十' : d < 30 ? `廿${n[d - 20]}` : '三十';
      return `${year ? `${year}年` : ''}${month}${day}`;
    } catch { return ''; }
  }
  function clock() {
    const date = new Date();
    $('header-date').textContent = new Intl.DateTimeFormat(LOC(), { month: 'long', day: 'numeric', weekday: 'long' }).format(date);
    $('lock-date').textContent = LOC() === 'zh-CN'
      ? `${new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' }).format(date)}${lunar(date) ? ` · ${lunar(date)}` : ''}`
      : new Intl.DateTimeFormat(LOC(), { month: 'long', day: 'numeric', weekday: 'long' }).format(date);
    $('lock-time').textContent = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    // the settings strip is short: date and weekday only (the lock screen itself also shows the lunar date)
    $('hero-lock-date').textContent = $('lock-date').textContent.split(' · ')[0]; $('hero-lock-time').textContent = $('lock-time').textContent;
    if (rollover()) render();
  }
  // Lock mode (Android LockActivity): only the designed lock screen, over the system lock screen.
  if (LOCK_MODE) {
    document.body.classList.add('lock-mode');
    $('lock-exit').hidden = false;
    // 1.35: 「上滑或轻点进入手机」 shows the first 3 times; after that only the bar stays (the guide explains it too)
    const exitHint = () => document.body.classList.toggle('exit-hint-off', (state.settings.exitHintShows || 0) >= 3);
    exitHint();
    const leave = openApp => { try { ANDROID.unlock(openApp); } catch { /* ignore */ } };
    /* 1.42: a light touch no longer opens the phone. The bottom bar and the 「全部完成 · 全部清单」 line used to open it
       with one tap — easy to hit by accident, and with face unlock the phone then opened straight away. Now only a
       real swipe up does it: at least 120px, mostly upward, within a second. 「解锁查看」 (privacy mode) stays a button. */
    $('see-all').classList.add('lock-static'); $('see-all').tabIndex = -1;
    $('see-all').addEventListener('click', event => event.stopImmediatePropagation(), true);
    $('lock-exit').addEventListener('click', event => event.preventDefault());
    $('activity-list').addEventListener('click', event => { if (event.target.closest('#lock-reveal')) leave(true); });
    let swipe = null;
    $('lockscreen').addEventListener('touchstart', event => {
      const t = event.touches[0];
      swipe = event.touches.length > 1 || event.target.closest('#activity, #lock-add') ? null : { x: t.clientX, y: t.clientY, at: Date.now() };
    }, { passive: true });
    $('lockscreen').addEventListener('touchend', event => {
      const s = swipe; swipe = null; if (!s) return;
      const t = event.changedTouches[0], up = s.y - t.clientY, side = Math.abs(t.clientX - s.x);
      if (up > 120 && side < up * 0.6 && Date.now() - s.at < 1000) leave(false);
    });
    $('lockscreen').addEventListener('touchcancel', () => { swipe = null; });
    /* 1.25: add a to-do right on the lock screen, without unlocking.
       1.30: the panel opens at the top, above the keyboard.
       1.31: every choice the app's add sheet has — date (今天/明天/选日期), time (presets/自定) with 到点响铃, repeat,
       duration (presets/自定) with its ring, group — as chips; the date and time pickers sit invisibly under their chip
       (the system box looked broken). The panel and the 「加一件」 button take the lock cards' own look, so they match
       every theme and wallpaper. */
    const lockForm = $('lock-add'), lockInput = $('lock-add-input'), lockOpen = $('lock-add-open');
    const lockOpt = { group: '', when: 'today', date: '', repeat: 'none', time: '', ring: false, duration: 0, durRing: false, customTime: false, customDur: false };
    lockOpen.hidden = false;
    // 1.35: a small ＋ at the end of the 「今天的待办」 line instead of a big button over the list
    $('activity').querySelector('.activity-heading')?.append(lockOpen);
    const chip = (attr, v, label, on) => `<button type="button" class="lock-chip${on ? ' on' : ''}" ${attr}="${esc(String(v))}">${label}</button>`;
    const TIMES = ['09:00', '12:00', '18:00', '21:00'], DURS = [[15, '15分钟'], [25, '25分钟'], [30, '30分钟'], [45, '45分钟'], [60, '1小时']];
    const drawLockAdd = () => {
      if (!state.groups.some(g => g.id === lockOpt.group)) lockOpt.group = state.groups.some(g => g.id === state.settings.lockAddGroup) ? state.settings.lockAddGroup : state.groups[0]?.id;
      const o = lockOpt, row = (label, body, hidden) => hidden ? '' : `<div class="lock-add-opt"><span>${label}</span><div class="lock-add-pills">${body}</div></div>`;
      const customTimeOn = o.time && (o.customTime || !TIMES.includes(o.time)), customDurOn = o.duration > 0 && (o.customDur || !DURS.some(([m]) => m === o.duration));
      $('lock-add-opts').innerHTML =
        row('日期', chip('data-lk-when', 'today', '今天', o.when === 'today') + chip('data-lk-when', 'tomorrow', '明天', o.when === 'tomorrow')
          + `<label class="lock-chip lock-pick${o.when === 'pick' ? ' on' : ''}"><span>${o.when === 'pick' && o.date ? dateLabel(o.date) : '选日期'}</span><input type="date" id="lock-add-date" value="${o.date}" min="${dayKey()}"></label>`, o.repeat !== 'none')
        + row('提醒', chip('data-lk-time', '', '不提醒', !o.time) + TIMES.map(t => chip('data-lk-time', t, t, o.time === t && !customTimeOn)).join('')
          + `<label class="lock-chip lock-pick${customTimeOn ? ' on' : ''}"><span>${customTimeOn ? o.time : '自定'}</span><input type="time" id="lock-add-time" value="${customTimeOn ? o.time : ''}"></label>`)
        + row('到点', chip('data-lk-ring', '0', '提示音', !o.ring) + chip('data-lk-ring', '1', '闹钟响铃', o.ring), !o.time)
        + row('重复', Object.entries(repeats).map(([k, label]) => chip('data-lk-repeat', k, label, o.repeat === k)).join(''))
        + row('时长', chip('data-lk-dur', 0, '不计时', !o.duration) + DURS.map(([m, label]) => chip('data-lk-dur', m, label, o.duration === m && !customDurOn)).join('')
          + `<label class="lock-chip lock-num${customDurOn ? ' on' : ''}"><input type="number" id="lock-add-dur" min="1" max="600" inputmode="numeric" placeholder="自定" value="${customDurOn ? o.duration : ''}"><span>分钟</span></label>`)
        + row('结束时', chip('data-lk-durring', '0', '提示音', !o.durRing) + chip('data-lk-durring', '1', '闹钟响铃', o.durRing), !o.duration)
        + row('分组', state.groups.map(g => `<button type="button" class="lock-chip${g.id === o.group ? ' on' : ''}" data-lk-group="${esc(g.id)}" style="--g:${g.color}">${g.icon ? icon(g.icon) : '<span class="dot"></span>'}${esc(g.name)}</button>`).join(''));
      icons($('lock-add-opts'));
      // keep each row's chosen chip in view (rows scroll sideways)
      $('lock-add-opts').querySelectorAll('.lock-add-pills').forEach(row => { const on = row.querySelector('.on'); if (on && on.offsetLeft + on.offsetWidth > row.clientWidth - 16) row.scrollLeft = on.offsetLeft - 24; });
      ['lock-add-date', 'lock-add-time'].forEach(id => $(id)?.addEventListener('click', e => { try { e.target.showPicker(); } catch { /* the tap opens it */ } }));
    };
    // the lock cards' material (background, blur, border, radius, ink) for the panel and the button
    const matchCards = () => {
      const card = document.querySelector('#activity-list .lock-group');
      [lockForm, lockOpen].forEach(el => { ['background', 'color', 'border', 'box-shadow', 'backdrop-filter', '-webkit-backdrop-filter'].forEach(k => el.style.removeProperty(k)); });
      if (!card) return;
      const cs = getComputedStyle(card);
      // 「添加」: filled with the card's ink, its text in whichever of white/near-black reads on it
      const rgb = (cs.color.match(/[\d.]+/g) || [0, 0, 0]).map(Number), lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
      [lockForm, lockOpen].forEach(el => { el.style.setProperty('--lk-ink', cs.color); el.style.setProperty('--lk-on', lum > .55 ? '#16161a' : '#fff'); });
      [lockForm, lockOpen].forEach(el => {
        el.style.background = el === lockForm ? cs.backgroundColor : cs.background; // the panel: the card's colour without its pattern (ruled lines ran through the text) el.style.color = cs.color; el.style.border = cs.border; el.style.boxShadow = cs.boxShadow;
        el.style.backdropFilter = cs.backdropFilter; el.style.webkitBackdropFilter = cs.webkitBackdropFilter || cs.backdropFilter;
      });
    };
    // match the cards from the start (and whenever they are redrawn: theme, wallpaper or list changes)
    matchCards();
    new MutationObserver(() => { if (lockForm.hidden) matchCards(); }).observe($('activity-list'), { childList: true });
    const closeLockAdd = () => { lockForm.hidden = true; lockOpen.hidden = false; document.body.classList.remove('lock-adding'); lockInput.value = ''; lockInput.blur(); };
    lockOpen.addEventListener('click', () => { Object.assign(lockOpt, { when: 'today', date: '', repeat: 'none', time: '', ring: false, duration: 0, durRing: false, customTime: false, customDur: false }); drawLockAdd(); matchCards(); lockForm.hidden = false; lockOpen.hidden = true; document.body.classList.add('lock-adding'); lockInput.focus(); try { ANDROID?.showKeyboard?.(); } catch { /* older app */ } });
    $('lock-add-cancel').addEventListener('click', closeLockAdd);
    lockForm.addEventListener('click', event => {
      const b = event.target.closest('button'); if (!b || !lockForm.contains(b)) return;
      const d = b.dataset;
      if (d.lkGroup) lockOpt.group = d.lkGroup;
      else if (d.lkWhen) { lockOpt.when = d.lkWhen; lockOpt.date = ''; }
      else if (d.lkTime !== undefined) { lockOpt.time = d.lkTime; lockOpt.customTime = false; if (!lockOpt.time) lockOpt.ring = false; }
      else if (d.lkRing) lockOpt.ring = d.lkRing === '1';
      else if (d.lkRepeat) lockOpt.repeat = d.lkRepeat;
      else if (d.lkDur !== undefined) { lockOpt.duration = Number(d.lkDur); lockOpt.customDur = false; if (!lockOpt.duration) lockOpt.durRing = false; }
      else if (d.lkDurring) lockOpt.durRing = d.lkDurring === '1';
      else return;
      drawLockAdd();
    });
    lockForm.addEventListener('change', event => {
      const t = event.target;
      if (t.id === 'lock-add-date') { if (isDayKey(t.value)) { lockOpt.date = t.value; lockOpt.when = t.value === dayKey() ? 'today' : t.value === addDays(dayKey(), 1) ? 'tomorrow' : 'pick'; } drawLockAdd(); }
      if (t.id === 'lock-add-time') { if (/^\d\d:\d\d$/.test(t.value)) { lockOpt.time = t.value; lockOpt.customTime = true; } drawLockAdd(); }
      if (t.id === 'lock-add-dur') { const n = Math.round(Number(t.value)); if (n >= 1 && n <= 600) { lockOpt.duration = n; lockOpt.customDur = true; } drawLockAdd(); }
    });
    lockForm.addEventListener('submit', event => {
      event.preventDefault();
      const title = lockInput.value.trim();
      if (!title) { lockInput.focus(); return; }
      const group = state.groups.some(g => g.id === lockOpt.group) ? lockOpt.group : state.groups[0]?.id;
      const date = lockOpt.when === 'tomorrow' ? addDays(dayKey(), 1) : lockOpt.when === 'pick' && lockOpt.date ? lockOpt.date : '';
      const task = normalizeTask({ id: newId(), title, group, duration: lockOpt.duration, time: lockOpt.time, ring: !!(lockOpt.time && lockOpt.ring), durRing: !!(lockOpt.duration && lockOpt.durRing), repeat: lockOpt.repeat, repeatDay: weekday(date || dayKey()), date: lockOpt.repeat === 'none' ? (date === dayKey() ? '' : date) : '', createdAt: Date.now() });
      state.tasks.push(task);
      state.settings.lockAddGroup = group;
      save(); render();
      lockInput.value = ''; lockInput.focus();
      showToast(dueToday(task) ? '已添加到今天' : `已添加：${lockOpt.repeat === 'none' ? dateLabel(task.date) : repeatLabel(task)}`);
    });
    lockInput.addEventListener('keydown', event => { if (event.key === 'Escape') closeLockAdd(); });
    // touches inside the panel must not count as the swipe-up that leaves the lock view
    ['touchstart', 'touchend'].forEach(t => [lockForm, lockOpen].forEach(el => el.addEventListener(t, event => event.stopPropagation(), { passive: true })));
    // the lock view stays loaded between screen-offs (Android keeps it in the background): catch up on a new day too
    window.suisuiLockShown = () => { state.settings.exitHintShows = (state.settings.exitHintShows || 0) + 1; save(); document.body.classList.toggle('exit-hint-off', state.settings.exitHintShows > 3); setTimeout(fitLockList, 60); if (!$('lock-add').hidden) { $('lock-add').hidden = true; $('lock-add-open').hidden = false; document.body.classList.remove('lock-adding'); } rollover({ announce: false }); $('activity-list').scrollTop = 0; clock(); };
  }
  let booted = false;
  rollover({ announce: false });
  booted = true;
  const params = new URLSearchParams(location.search);
  window.SuiSuiI18n?.setLang(state.settings.lang);
  setupPickers();
  placeChrome(); phoneQuery.addEventListener?.('change', placeChrome);
  setView(LOCK_MODE ? 'tasks' : params.get('view')); if (params.get('page')) openSettingsPage(params.get('page')); render(); applySettings(); clock(); save(); renderInstallBanner();
  if (ANDROID && !LOCK_MODE && state.settings.lockScreen && !state.settings.androidSetupSeen) setTimeout(openAndroidSetup, 600);
  if (ANDROID && !LOCK_MODE) setTimeout(() => { try { if (!document.querySelector('dialog[open]')) checkLockKilled(androidPermissions()); } catch { /* ignore */ } }, 1500);
  // 1.37: a brand-new install (nothing saved yet) on Android: offer to bring back the list from the automatic backup
  // 1.39: a running timer on a lock card is a solid pill in the card's ink, its text white or near-black — whichever reads
  const inkTimers = () => document.querySelectorAll('#activity-list .lock-group').forEach(card => {
    const c = getComputedStyle(card).color, v = (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    const lum = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / (c.startsWith('color(') ? 1 : 255);
    card.style.setProperty('--tm-ink', c); card.style.setProperty('--tm-on', lum > .55 ? '#16161a' : '#fff');
  });
  if (LOCK_MODE && $('activity-list')) { inkTimers(); new MutationObserver(inkTimers).observe($('activity-list'), { childList: true }); }
  // 1.39: the app opened with an empty list: if the phone still has an automatic backup, ask right away (no file hunting).
  // Once 「不用了」 is tapped it does not ask again until there is a newer backup.
  if (ANDROID && !LOCK_MODE && !DEMO) {
    const list = (state.tasks.length || state.archive.length) ? [] : readAutoBackups();
    let skipped = 0; try { skipped = Number(localStorage.getItem('suisui-restore-skip')) || 0; } catch { /* ignore */ }
    if (!list.length) {
      if (!hadSaved && typeof NATIVE?.autoBackup === 'function') setTimeout(() => {
        if (!state.tasks.length && !state.archive.length) showToast('以前用过碎碎清单？可以从「下载/碎碎清单」里的自动备份恢复待办', () => $('import-file').click(), '导入备份', 10000);
      }, 2600);
    } else if (!(list[0].at && list[0].at <= skipped)) {
      // wait until the first-run permission guide (or any other sheet) is closed, then ask
      let tries = 0;
      const ask = () => {
        if (state.tasks.length || state.archive.length) return;
        if (document.querySelector('dialog[open]')) { if (++tries < 200) setTimeout(ask, 1500); return; }
        openRestore(list, true);
      };
      setTimeout(ask, 1800);
    }
  }
  if (ANDROID && typeof NATIVE?.listBackups === 'function') $('restore-auto-button').hidden = false;
  $('restore-auto-button').addEventListener('click', () => openRestore(readAutoBackups(), false));
  const skipRestore = () => { try { const l = readAutoBackups(); localStorage.setItem('suisui-restore-skip', String(l[0]?.at || Date.now())); } catch { /* ignore */ } $('restore-dialog').close(); };
  $('restore-skip').addEventListener('click', skipRestore);
  $('restore-cancel').addEventListener('click', skipRestore);
  if (!LOCK_MODE) {
    const addFromLock = () => {
      let at = 0; try { at = Number(localStorage.getItem('suisui-open-add')) || 0; localStorage.removeItem('suisui-open-add'); } catch { /* ignore */ }
      if (at && Date.now() - at < 60000) setTimeout(openAdd, 250);
    };
    addFromLock();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) addFromLock(); });
  }
  renderBackupState();
  if (!LOCK_MODE && !PREVIEW) backupNudge();
  if (isStandalone()) requestPersistence();
  else navigator.storage?.persisted?.().then(value => { persisted = value; $('storage-status').textContent = storageCopy(); }).catch(() => {});
  setInterval(clock, 30000);
  // Test and support hook: lets automated checks and support staff inspect the state without touching storage.
  window.suisui = { dayKey, rollover: () => rollover(), notificationContent, dueToday, version: SCHEMA };
  // Pro (app/pro.js) reads and changes state through this; the base app runs the same without it.
  window.suisui.pro = {
    get state() { return state; }, save, render, applySettings, closeEdit, normalizeTask, normalizeArchived, normalizeGroups, normalizeLog, cleanSettings, openSettingsPage, renderSettingsSummary, showToast, hideToast, icons, esc, dayKey, addDays, pending, groupOf, haptic, lunar,
    native: NATIVE, platform: IOS_APP ? 'ios' : ANDROID ? 'android' : 'web', isPreview: PREVIEW, lockMode: LOCK_MODE,
    saveImage(canvas, name) { posterBlob = null; return new Promise(resolve => canvas.toBlob(async blob => { posterBlob = blob; posterName = name; $('poster-image').src = canvas.toDataURL('image/png'); await savePoster(); resolve(); }, 'image/png')); }
  };
  window.dispatchEvent(new Event('suisui:ready'));
  /* 1.24 平板版（只在平板上出现，手机和电脑网页不变）。
     - 侧栏：左边原来的图标栏变成带文字的侧栏：新建待办、今天 / 各分组 / 重复（带件数）、回顾、设置。
       点分组就是点清单里原来的分组筛选（同一个 filter，同一套逻辑）。
     - 右栏（横屏）：今天的日期和农历、完成进度、正在专注的事、接下来的提醒、今天做完的事。
     样式在 settings.css 末尾「1.24 平板版」；只有 html.tablet-ui 且够宽时才显示。 */
  const PAD = (() => {
    const html = document.documentElement;
    const en = () => LOC() === 'en-US';
    const T = (zh, english) => (en() ? english : zh);
    let built = false;
    function build() {
      if (built || LOCK_MODE) return;
      const nav = document.querySelector('.navigation'), shell = document.querySelector('.app-shell');
      if (!nav || !shell) return;
      built = true;
      const brand = nav.querySelector('.brand');
      if (brand) brand.insertAdjacentHTML('beforeend', `<span class="pad-word">${T('碎碎清单', 'SuiSui')}</span>`);
      nav.querySelector('#fab-add')?.insertAdjacentHTML('afterend',
        `<button type="button" class="pad-new" id="pad-new">${icon('plus')}<span>${T('新建待办', 'New to-do')}</span></button><div class="pad-lists" id="pad-lists" role="group" aria-label="${T('清单', 'Lists')}"></div>`);
      shell.insertAdjacentHTML('beforeend', `<aside class="pad-aside" id="pad-aside" aria-label="${T('今天概览', 'Today at a glance')}"></aside>`);
      $('pad-new').addEventListener('click', () => {
        if (document.body.dataset.view !== 'tasks') document.querySelector('.nav-button[data-view=tasks]')?.click();
        requestAnimationFrame(() => { const i = $('task-input'); i?.focus(); i?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
      });
      $('pad-lists').addEventListener('click', e => {
        const b = e.target.closest('[data-pad-filter]'); if (!b) return;
        if (document.body.dataset.view !== 'tasks') document.querySelector('.nav-button[data-view=tasks]')?.click();
        document.querySelector(`#filter-tabs [data-filter="${CSS.escape(b.dataset.padFilter)}"]`)?.click();
        update();
        scrollTo({ top: 0, behavior: 'smooth' });
      });
      // the view changes without a render (回顾 / 设置): keep the selected row right
      new MutationObserver(update).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
      icons(nav);
    }
    function update() {
      if (!built) return;
      const todo = pending(), done = doneList();
      const view = document.body.dataset.view || 'tasks';
      const count = id => todo.filter(t => id === 'all' || groupOf(t.group).id === id).length;
      const repeating = state.tasks.filter(t => t.repeat !== 'none').length;
      const row = (id, lead, name, n) => `<button type="button" class="pad-list${view === 'tasks' && filter === id ? ' on' : ''}" data-pad-filter="${esc(id)}" aria-pressed="${view === 'tasks' && filter === id}">${lead}<span class="pad-list-name">${name}</span><span class="pad-list-n">${n || ''}</span></button>`;
      $('pad-lists').innerHTML = row('all', icon('sun'), T('今天', 'Today'), count('all')) +
        state.groups.map(g => row(g.id, `<span class="pad-dot" style="--dot:${esc(g.color)}"></span>`, esc(g.name), count(g.id))).join('') +
        (repeating ? row('repeat', icon('repeat'), T('重复', 'Repeating'), repeating) : '');
      // 右栏：不重复主栏已有的日期和进度，放主栏没有的——本周、专注、接下来、之后几天、今天做完的
      const today = dayKey(), wd = (weekday(today) + 6) % 7, monday = addDays(today, -wd);
      const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
      const per = days.map(k => state.log.filter(x => x.at && dayKey(new Date(x.at)) === k).length);
      const top = Math.max(1, ...per), weekTotal = per.reduce((a, b) => a + b, 0);
      const WK = en() ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['一', '二', '三', '四', '五', '六', '日'];
      const next = todo.filter(t => t.time).map(t => ({ t, at: reminderAt(t) })).filter(x => x.at >= Date.now() - 60000).sort((a, b) => a.at - b.at).slice(0, 4);
      const soon = later().slice(0, 4);
      const tm = state.timer, focusTask = tm && state.tasks.find(x => x.id === tm.id);
      $('pad-aside').innerHTML = `
        <section class="pad-week" aria-label="${T('本周完成', 'This week')}">
          <h3>${T('本周', 'This week')}<span>${T(`完成 ${weekTotal} 件`, `${weekTotal} done`)}</span></h3>
          <div class="pad-bars">${per.map((n, i) => `<div class="pad-bar${i === wd ? ' now' : ''}${i > wd ? ' ahead' : ''}"><i style="--h:${n ? Math.max(.12, n / top) : 0}"></i><b>${n || ''}</b><span>${WK[i]}</span></div>`).join('')}</div>
        </section>
        ${focusTask ? `<section class="pad-block pad-focus"><h3>${T('正在专注', 'Focusing')}</h3><p class="pad-focus-title">${esc(focusTask.title)}</p><p class="pad-focus-time" data-timer-text></p></section>` : ''}
        <section class="pad-block"><h3>${T('接下来', 'Up next')}</h3>${next.length
          ? `<ul class="pad-next">${next.map(({ t }) => `<li><time>${esc(t.time)}</time><span>${esc(t.title)}</span></li>`).join('')}</ul>`
          : `<p class="pad-empty">${T('今天剩下的时间没有提醒', 'No more reminders today')}</p>`}</section>
        ${soon.length ? `<section class="pad-block"><h3>${T('之后', 'Later')}</h3><ul class="pad-next pad-later">${soon.map(t => `<li><time>${esc(dateLabel(nextDue(t, today)).replace(/ .*/, ''))}</time><span>${esc(t.title)}</span></li>`).join('')}</ul></section>` : ''}
        <section class="pad-block"><h3>${T('今天做完的', 'Done today')}${done.length ? `<span>${done.length}</span>` : ''}</h3>${done.length
          ? `<ul class="pad-done">${done.slice(-6).reverse().map(t => `<li>${icon('check')}<s>${esc(t.title)}</s></li>`).join('')}</ul>`
          : `<p class="pad-empty">${T('做完第一件，它会出现在这里', 'Finish one and it shows up here')}</p>`}</section>`;
      icons($('pad-aside')); icons($('pad-lists'));
    }
    window.addEventListener('suisui:render', () => { build(); update(); });
    // the first render ran before this file loaded
    try { build(); update(); } catch (e) { console.error(e); }
    return { build, update };
  })();

  // 1.46: every part of the App ran — tell the startup watchdog in index.html (it shows a clear message otherwise)
  window.suisuiBooted = true;
  if (window.suisuiBootOk) window.suisuiBootOk();
})();
