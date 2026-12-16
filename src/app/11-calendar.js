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
