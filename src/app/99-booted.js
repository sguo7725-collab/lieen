
  // 1.46: every part of the App ran — tell the startup watchdog in index.html (it shows a clear message otherwise)
  window.suisuiBooted = true;
  if (window.suisuiBootOk) window.suisuiBootOk();
