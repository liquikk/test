// Запись экрана со сценарием и подписями. Использование: const { record } = require('../tools/record.cjs')
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
async function record({ url, out, width = 1280, height = 720, script, poster, bottom = 22 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-')), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width, height }, recordVideo: { dir, size: { width, height } } }), p = await ctx.newPage(); const t0 = Date.now();
  await ctx.addInitScript(bottom => addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div'); c.id = '__cap'; c.style.cssText = 'position:fixed;left:50%;bottom:' + bottom + 'px;transform:translateX(-50%);background:#0f2f36;color:#fff;font:600 21px/1.35 "Golos Text",sans-serif;padding:12px 22px;border-radius:8px;z-index:99999;width:max-content;max-width:86%;text-align:center;opacity:0;transition:opacity .25s;box-shadow:0 6px 30px #0005;pointer-events:none';
    const m = document.createElement('div'); m.id = '__cur'; m.style.cssText = 'position:fixed;width:22px;height:22px;border-radius:50%;background:#e3a008cc;border:2px solid #fff;z-index:99998;left:-50px;top:0;transform:translate(-50%,-50%);transition:left .45s cubic-bezier(.3,.7,.3,1),top .45s cubic-bezier(.3,.7,.3,1);pointer-events:none;box-shadow:0 0 0 1px #0004';
    document.body.append(c, m);
  }), bottom);
  await p.goto(url, { waitUntil: 'load' });
  const h = {
    p, ctx, wait: ms => p.waitForTimeout(ms),
    cap: async (t, ms = 1800) => { await p.evaluate(t => { const c = document.getElementById('__cap'); if (!c) return; if (t) c.textContent = t; c.style.opacity = t ? 1 : 0; }, t); await p.waitForTimeout(ms); },
    move: async sel => { const l = typeof sel === 'string' ? p.locator(sel).first() : sel; await l.scrollIntoViewIfNeeded(); const x = await l.boundingBox(); await p.evaluate(([x, y]) => { const m = document.getElementById('__cur'); if (m) { m.style.left = x + 'px'; m.style.top = y + 'px'; } }, [x.x + x.width / 2, x.y + x.height / 2]); await p.waitForTimeout(480); return l; },
    click: async (sel, ms = 700) => { const l = await h.move(sel); await l.click(); await p.waitForTimeout(ms); },
    type: async (sel, text, ms = 300) => { const l = await h.move(sel); await l.fill(''); await l.pressSequentially(text, { delay: 45 }); await p.waitForTimeout(ms); }
  };
  await p.waitForTimeout(300); const cut = (Date.now() - t0) / 1000; await script(h); if (poster) { await p.evaluate(() => { for (const i of ['__cap', '__cur']) { const e = document.getElementById(i); if (e) e.style.display = 'none'; } }); await p.screenshot({ path: poster, type: 'jpeg', quality: 82 }); }
  await ctx.close(); await b.close(); const f = path.join(dir, fs.readdirSync(dir)[0]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, cut - 0.4)), '-i', f, '-c:v', 'libx264', '-crf', '25', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out]);
  const d = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString().trim(); console.log(out, Math.round(d) + ' с', Math.round(fs.statSync(out).size / 1024) + ' КБ'); fs.rmSync(dir, { recursive: true });
}
module.exports = { record };
