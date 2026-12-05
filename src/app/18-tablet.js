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
