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
