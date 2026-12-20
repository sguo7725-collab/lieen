  /* ---------- 1.49 问题上报 ----------
     自动发给我们的服务器：启动失败（由 index.html 的看门狗记下）、运行中的脚本错误、安卓记录的闪退和「应用无响应」。
     只发问题本身、App 版本、平台、机型和匿名设备号，不发任何待办内容。每次打开最多发 8 条，同样的错误只发一次。 */
  const REPORT_TO = String(CFG.server || CFG.accountServer || '').replace(/\/$/, '');
  const REPORT_ON = !!REPORT_TO && !API.isPreview && !SHOW;
  const sentSigs = new Set(); let sentCount = 0;
  const webVer = () => (/Chrome\/(\d+)/.exec(navigator.userAgent) || /Version\/([\d.]+)/.exec(navigator.userAgent) || [])[1] || '';
  function sendReports(list) {
    if (!REPORT_ON || !list.length) return;
    const fresh = list.filter(r => { const k = r.kind + '|' + r.msg; if (sentSigs.has(k) || sentCount >= 8) return false; sentSigs.add(k); sentCount++; return true; });
    if (!fresh.length) return;
    fetch(REPORT_TO + '/api/report', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device: deviceId(), platform: API.platform, model: deviceModel(), version: document.querySelector('meta[name=app-version]')?.content || '', web: webVer(),
        reports: fresh.map(r => ({ kind: r.kind, msg: String(r.msg || '').slice(0, 300), stack: String(r.stack || '').slice(0, 4000) })) }) }).catch(() => {});
  }
  if (REPORT_ON) {
    window.addEventListener('error', e => {
      if (!(e instanceof ErrorEvent) || !e.message) return; // a missing image or font is not an error
      if (/ResizeObserver loop/.test(e.message)) return;     // harmless browser noise
      sendReports([{ kind: 'error', msg: e.message + (e.filename ? ` @${String(e.filename).split('/').pop()}:${e.lineno}` : ''), stack: e.error?.stack || '' }]);
    });
    window.addEventListener('unhandledrejection', e => {
      const r = e.reason; if (!r || r?.name === 'AbortError') return;
      sendReports([{ kind: 'error', msg: 'Promise: ' + (r.message || String(r)), stack: r.stack || '' }]);
    });
    setTimeout(() => {
      const list = [];
      try { list.push(...JSON.parse(localStorage.getItem('suisui-problems') || '[]')); localStorage.removeItem('suisui-problems'); } catch { /* ignore */ }
      try { list.push(...JSON.parse(window.SuiSuiAndroid?.problems?.() || '[]')); } catch { /* older app */ }
      sendReports(list);
    }, 4000);
  }
