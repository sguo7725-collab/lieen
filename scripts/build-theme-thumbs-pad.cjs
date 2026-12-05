// 1.24 平板：外观画廊在平板上显示每个主题的平板画面（横屏 1180×820），不是手机画面。
// node scripts/build-theme-thumbs-pad.cjs  (needs the local server) → app/assets/themes/<id>-pad[-en].jpg（480 宽）
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const url = process.env.LOCKTODO_URL || 'http://localhost:8793';
const out = path.join(__dirname, '..', 'app', 'assets', 'themes'), tmp = path.join(out, 'pad-tmp'); fs.mkdirSync(tmp, { recursive: true });
const ids = ['ui-glass', 'ui-paper', 'ui-night', 'dawn', 'day', 'night', 'bloom', 'riso', 'room', 'fluff'];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true, reducedMotion: 'reduce' });
  const p = await c.newPage();
  for (const lang of ['zh', 'en']) for (const id of ids) {
    await p.goto(`${url}/?showcase=${id}&view=home${lang === 'en' ? '&lang=en' : ''}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    for (const n of [2, 1]) { await p.locator('#task-list [data-action=complete]').nth(n).click(); await p.waitForTimeout(900); }
    await p.evaluate(() => { document.querySelector('.toast')?.remove(); scrollTo(0, 0); });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(tmp, `${id}${lang === 'en' ? '-en' : ''}.png`) });
    console.log(id, lang);
  }
  await b.close();
  execFileSync('python3', ['-c', `
import os, glob
from PIL import Image
d, t = ${JSON.stringify(out)}, ${JSON.stringify(tmp)}
W = 480
pics = {}
for f in glob.glob(os.path.join(t, '*.png')):
    k = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGB'); im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
    pics[k] = im; im.save(os.path.join(d, k.replace('-en', '') + '-pad' + ('-en' if k.endswith('-en') else '') + '.jpg'), quality=82, optimize=True, progressive=True); os.remove(f)
for suf in ('', '-en'):
    a, b, c = pics['dawn' + suf], pics['day' + suf], pics['night' + suf]; w3 = W // 3
    auto = Image.new('RGB', a.size)
    for i, im in enumerate((a, b, c)): auto.paste(im.crop((i * w3, 0, (i + 1) * w3 if i < 2 else W, im.height)), (i * w3, 0))
    auto.save(os.path.join(d, 'auto-pad' + suf + '.jpg'), quality=82, optimize=True, progressive=True)
os.rmdir(t)
`]);
})();
