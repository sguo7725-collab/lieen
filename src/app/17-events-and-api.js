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
        + row('到点', chip('data-lk-ring', '0', '弹通知', !o.ring) + chip('data-lk-ring', '1', '响铃提醒', o.ring), !o.time)
        + row('重复', Object.entries(repeats).map(([k, label]) => chip('data-lk-repeat', k, label, o.repeat === k)).join(''))
        + row('时长', chip('data-lk-dur', 0, '不计时', !o.duration) + DURS.map(([m, label]) => chip('data-lk-dur', m, label, o.duration === m && !customDurOn)).join('')
          + `<label class="lock-chip lock-num${customDurOn ? ' on' : ''}"><input type="number" id="lock-add-dur" min="1" max="600" inputmode="numeric" placeholder="自定" value="${customDurOn ? o.duration : ''}"><span>分钟</span></label>`)
        + row('结束时', chip('data-lk-durring', '0', '只弹通知', !o.durRing) + chip('data-lk-durring', '1', '响铃提醒', o.durRing), !o.duration)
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
