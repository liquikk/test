// Разбор команды оболочки на простые команды. Понимает кавычки, цепочки, вложенные $(...), bash -c, xargs и смену папки
export function norm(p) { const abs = p.startsWith('/'), out = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') { if (out.length && out.at(-1) !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(s); } return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.'); }
export const resolve = (cwd, p, home = '/home/user') => norm(p === '~' || p.startsWith('~/') ? home + p.slice(1) : p.startsWith('/') ? p : cwd + '/' + p);

/** Слова и операторы. У слова: text, dyn (внутри переменная или вложенная команда), glob, subs (вложенные команды). */
export function lex(src) {
  const out = []; let i = 0, w = null; const word = () => (w ??= { text: '', dyn: false, glob: false, subs: [], q: false }), flush = () => { if (w) out.push(w); w = null; }, here = [];
  const sub = open => { let d = 1, j = i, q = ''; while (j < src.length) { const c = src[j]; if (q) { if (c === '\\' && q === '"') j++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '\\') j++; else if (open === '(' && c === '(') d++; else if (c === (open === '(' ? ')' : '`') && !--d) break; j++; } const s = src.slice(i, j); i = j + 1; return s; };
  const dollar = () => { if (src[i + 1] === '(') { i += 2; word().dyn = true; w.text += '$()'; w.subs.push(sub('(')); return; } const m = src.slice(i).match(/^\$(\{[^}]*\}|[A-Za-z_]\w*|[?#@*!$0-9-])/); if (!m) { word().text += '$'; i++; return; } const n = m[1].replace(/[{}]/g, ''); word(); if (n === 'HOME') w.text += '~'; else if (n === 'PWD') w.text += '.'; else { w.dyn = true; w.text += m[0]; } i += m[0].length; };
  while (i < src.length) { const c = src[i];
    if (c === '\\') { if (src[i + 1] === '\n') i += 2; else { word().text += src[i + 1] ?? ''; i += 2; } continue; }
    if (c === "'") { const j = src.indexOf("'", i + 1), e = j < 0 ? src.length : j; word().text += src.slice(i + 1, e); w.q = true; i = e + 1; continue; }
    if (c === '"') { word().q = true; i++; while (i < src.length && src[i] !== '"') { if (src[i] === '\\') { w.text += src[i + 1] ?? ''; i += 2; } else if (src[i] === '$') dollar(); else if (src[i] === '`') { i++; w.dyn = true; w.text += '$()'; w.subs.push(sub('`')); } else w.text += src[i++]; } i++; continue; }
    if (c === '$') { dollar(); continue; } if (c === '`') { i++; word().dyn = true; w.text += '$()'; w.subs.push(sub('`')); continue; }
    if (c === '#' && !w) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '\n' && here.length) { flush(); out.push({ op: '\n' }); i++; for (const [end, t] of here.splice(0)) { let body = ''; while (i < src.length) { let j = src.indexOf('\n', i); if (j < 0) j = src.length; const l = src.slice(i, j); i = j + 1; if (l.trim() === end) break; body += l + '\n'; } t.body = body; } continue; }
    if (/\s/.test(c)) { flush(); if (c === '\n') out.push({ op: '\n' }); i++; continue; }
    if ((c === '<' || c === '>') && src[i + 1] === '(') { i += 2; word().dyn = true; w.text += '$()'; w.subs.push(sub('(')); continue; }
    const m = src.slice(i).match(/^(\d*|&)(<<<|<<-?|>>|>\||>|<)(&\d|&-)?/); if (m && (!w || !m[1] || /^\d*$/.test(w.text) === false)) { if (w && /^\d+$/.test(w.text) && !m[1]) w = null; flush(); i += m[0].length; if (m[3]) continue; if (m[2].startsWith('<<') && m[2] !== '<<<') { const e = src.slice(i).match(/^\s*(['"]?)([\w-]+)\1/); if (e) { i += e[0].length; const t = { op: 'heredoc', body: '' }; here.push([e[2], t]); out.push(t); } continue; } out.push({ op: m[2], redir: true }); continue; }
    const o = src.slice(i).match(/^(&&|\|\||\|&|;;|[;|&(){}])/); if (o && !('{}'.includes(o[0]) && (w || !/\s|;|$/.test(src[i + 1] ?? '')))) { flush(); out.push({ op: o[0] }); i += o[0].length; continue; }
    if (c === '*' || c === '?') word().glob = true; word().text += c; i++; }
  flush(); return out;
}
/** Простые команды по порядку: { argv, dyn, redir, stdin, piped, sudo, cwd }. */
export function parse(src, cwd = '/work', home = '/home/user', depth = 0) {
  const cmds = [], T = lex(String(src)); let cur = null, dir = cwd, piped = null; if (depth > 6) return [{ argv: ['?'], words: [], redir: [], cwd, deep: true }];
  const fresh = () => (cur ??= { words: [], redir: [], body: '', from: piped, cwd: dir }), done = op => {
    const c = cur; cur = null; const prev = piped; piped = null; if (c) { for (const w of c.words) for (const s of w.subs) cmds.push(...parse(s, dir, home, depth + 1)); let W = c.words, sudo = false, vars = 0;
      for (let k = 0; k < 12 && W.length; k++) { const a = W[0].text; if (/^\w+=/.test(a) && !W[0].q) { W = W.slice(1); vars = 1; continue; } if (['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!', 'done', 'fi'].includes(a)) { W = W.slice(1); continue; } const n = a.split('/').at(-1); if (n === 'sudo' || n === 'doas') { sudo = true; W = W.slice(1); while (W[0]?.text.startsWith('-')) W = W.slice(/^-[ugp]$/.test(W[0].text) ? 2 : 1); continue; } if (['env', 'nohup', 'time', 'command', 'exec', 'nice', 'builtin', 'stdbuf', 'setsid'].includes(n)) { W = W.slice(1); while (W[0]?.text.startsWith('-')) W = W.slice(1); continue; } if (n === 'timeout') { W = W.slice(1); while (W[0] && /^(-|\d)/.test(W[0].text)) W = W.slice(1); continue; } if (n === 'xargs') { W = W.slice(1); while (W[0]?.text.startsWith('-')) W = W.slice(/^-[InPLd]$/.test(W[0].text) ? 2 : 1); W = [...W, { text: '$()', dyn: true, subs: [] }]; continue; } break; }
      if (W.length || c.redir.length) { const argv = W.map(w => w.text), n = argv[0]?.split('/').at(-1), r = { argv: n ? [n, ...argv.slice(1)] : [], words: W, redir: c.redir, body: c.body, from: prev, cwd: dir, sudo };
        const inner = ['bash', 'sh', 'zsh', 'dash', 'ksh'].includes(n) ? argv.findIndex((a, i) => i && /^-\w*c$/.test(a)) : -1; if (inner > 0 && argv[inner + 1] !== undefined) { if (W[inner + 1].subs.length) cmds.push(r); cmds.push(...parse(argv[inner + 1], dir, home, depth + 1)); } else if (n === 'eval') cmds.push(...parse(argv.slice(1).join(' '), dir, home, depth + 1)); else cmds.push(r); if (['bash', 'sh', 'zsh'].includes(n) && c.body) cmds.push(...parse(c.body, dir, home, depth + 1));
        if (n === 'cd' || n === 'pushd') dir = W[1] ? (W[1].dyn ? '?' : resolve(dir === '?' ? '/?' : dir, argv[1], home)) : home; if (op === '|' || op === '|&') piped = r; } }
  };
  for (let i = 0; i < T.length; i++) { const t = T[i]; if (t.op === 'heredoc') { fresh().body = t.body; continue; } if (t.redir) { const f = T[i + 1]; if (f && !f.op) { fresh().redir.push({ op: t.op, path: f.text, dyn: f.dyn }); f.subs.forEach(s => cmds.push(...parse(s, dir, home, depth + 1))); i++; } continue; } if (t.op) { done(t.op); continue; } fresh().words.push(t); } done('');
  return cmds;
}
