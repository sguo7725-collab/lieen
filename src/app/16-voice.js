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
