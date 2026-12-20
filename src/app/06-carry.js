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
