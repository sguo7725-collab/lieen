/* 1.49 问题上报：App 自动发来的脚本错误、启动失败、安卓崩溃和「应用无响应」（卡死）。
   只记问题本身和版本、平台、机型、匿名设备号，不含待办内容。同一台设备同一个问题一天只记一次（次数 +1）。
   管理后台按问题汇总：出现了多少次、多少台设备、哪些机型和版本。 */
export function setupReports({ db, q, now, limited, cleanText, cleanDevice, sha }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      key TEXT PRIMARY KEY, sig TEXT NOT NULL, kind TEXT NOT NULL, msg TEXT NOT NULL, stack TEXT NOT NULL DEFAULT '',
      version TEXT NOT NULL DEFAULT '', platform TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', web TEXT NOT NULL DEFAULT '',
      device TEXT NOT NULL DEFAULT '', first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 1);
    CREATE INDEX IF NOT EXISTS reports_sig ON reports(sig, last_at);
    CREATE INDEX IF NOT EXISTS reports_last ON reports(last_at);
  `);
  const KINDS = new Set(['error', 'boot-error', 'boot-slow', 'crash', 'native', 'anr', 'lowmem']);
  // the same problem from different builds or line numbers still groups: digits and file positions are blurred
  const signature = (kind, msg) => kind + '|' + String(msg).replace(/@[^\s]*:\d+/g, '@').replace(/\d+/g, '#').slice(0, 160);

  function take(b, ip) {
    const list = Array.isArray(b.reports) ? b.reports.slice(0, 10) : [b];
    if (limited('report-ip:' + ip, 120, 36e5)) return { ok: false };
    const device = cleanDevice(b.device) || 'anon:' + sha(ip).slice(0, 12);
    if (limited('report-dev:' + device, 40, 864e5)) return { ok: false };
    const day = new Date(now() + 8 * 36e5).toISOString().slice(0, 10);
    let n = 0;
    for (const r of list) {
      const kind = KINDS.has(r?.kind) ? r.kind : null; if (!kind) continue;
      const msg = cleanText(r.msg, 300) || kind, sig = signature(kind, msg);
      const row = { sig, kind, msg, stack: String(r.stack || '').slice(0, 4000), version: cleanText(b.version, 24), platform: cleanText(b.platform, 12),
        model: cleanText(b.model, 40), web: cleanText(b.web, 24) };
      q(`INSERT INTO reports(key, sig, kind, msg, stack, version, platform, model, web, device, first_at, last_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET count = count + 1, last_at = excluded.last_at, stack = CASE WHEN excluded.stack != '' THEN excluded.stack ELSE stack END`)
        .run(sha(sig + '|' + device + '|' + day), sig, kind, msg, row.stack, row.version, row.platform, row.model, row.web, device, now(), now());
      n++;
    }
    // keep the table small
    const total = q('SELECT COUNT(*) n FROM reports').get().n;
    if (total > 5000) q('DELETE FROM reports WHERE key IN (SELECT key FROM reports ORDER BY last_at LIMIT ?)').run(total - 5000);
    return { ok: true, n };
  }

  /** Admin: problems of the last `days` days, most devices first. */
  function summary(days = 7) {
    const since = now() - days * 864e5;
    const groups = q(`SELECT sig, kind, MAX(msg) msg, SUM(count) times, COUNT(DISTINCT device) devices, MAX(last_at) last_at
      FROM reports WHERE last_at > ? GROUP BY sig ORDER BY devices DESC, times DESC LIMIT 60`).all(since);
    const detail = q(`SELECT version, platform, model, web, stack, last_at FROM reports WHERE sig = ? AND last_at > ? ORDER BY last_at DESC LIMIT 40`);
    const top = (rows, k) => Object.entries(rows.reduce((m, r) => (r[k] && (m[r[k]] = (m[r[k]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v, c]) => `${v}×${c}`);
    return {
      days,
      total: q('SELECT COUNT(DISTINCT device) n FROM reports WHERE last_at > ?').get(since).n,
      groups: groups.map(g => { const d = detail.all(g.sig, since); return { ...g, models: top(d, 'model'), versions: top(d, 'version'), platforms: top(d, 'platform'), stack: (d.find(x => x.stack) || {}).stack || '' }; }),
    };
  }
  return { take, summary };
}
