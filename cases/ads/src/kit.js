// Ставит кита в нужное место каждого макета и считает, где на буквы падает свет
import { robe, bear } from './scenes.js';
const IMG = { strip: { src: 'img/gift-strip.jpg', w: 2600, h: 620, cx: .621, cy: .64, ww: .175 }, wide: { src: 'img/gift-wide.jpg', w: 2400, h: 1350, cx: .668, cy: .665, ww: .332 }, tall: { src: 'img/gift-tall.jpg', w: 1200, h: 1800, cx: .523, cy: .668, ww: .46 } };
for (const a of document.querySelectorAll('.ab')) {
  if (a.dataset.scene) a.insertAdjacentHTML('afterbegin', { robe, bear }[a.dataset.scene](!!a.dataset.dark));
  const i = IMG[a.dataset.img]; if (!i) continue; const W = a.offsetWidth, H = a.offsetHeight, k = a.dataset.ww / (i.ww * i.w), x = a.dataset.x * W, y = a.dataset.y * H, L = x - i.cx * i.w * k, T = y - i.cy * i.h * k;
  a.style.background = `#02040f url(${i.src}) ${L}px ${T}px / ${i.w * k}px auto no-repeat`; if (L > 0 || T > 0 || L + i.w * k < W || T + i.h * k < H) a.dataset.gap = [L, T, L + i.w * k - W, T + i.h * k - H].map(Math.round).join(' ');
  for (const h of a.querySelectorAll('h2')) { h.style.setProperty('--lx', x - h.offsetLeft + 'px'); h.style.setProperty('--ly', y - h.offsetTop + 'px'); const far = Math.max(...[[0, 0], [h.offsetWidth, 0]].map(([u, v]) => Math.hypot(h.offsetLeft + u - x, h.offsetTop + v - y))); h.style.setProperty('--r', far * .98 + 'px'); }
}
await document.fonts.ready; window.__ready = true;
