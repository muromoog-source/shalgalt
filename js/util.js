/* Туслах функцууд */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const LETTERS = 'ABCDE';
const FILL_LETTERS = 'abcdefghijklmnop';
const round1 = x => Math.round(x * 10) / 10;
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;

function toast(msg, type = 'ok', ms = 2600) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('hide'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

function modal(html, opts = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}"><button class="modal-x" title="Хаах">×</button>${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); opts.onClose && opts.onClose(); };
  wrap.querySelector('.modal-x').onclick = close;
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  return { el: wrap.querySelector('.modal'), close };
}

function confirmBox(msg) { return window.confirm(msg); }

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function stdev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / (arr.length - 1));
}
function fmtNum(x, d = 1) {
  if (x == null || isNaN(x)) return '–';
  const r = Math.round(x * 10 ** d) / 10 ** d;
  return String(r).replace('.', ',');
}
function fmtDate(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
/* Монгол хэлний харьцуулалт */
const collator = new Intl.Collator('mn');
const byName = (a, b) => collator.compare(a.last + a.first, b.last + b.first);
const byClass = (a, b) => (parseInt(a, 10) || 999) - (parseInt(b, 10) || 999) || collator.compare(String(a), String(b));
const normCls = c => { c = String(c || '').trim().replace(/\s+/g, ''); const m = c.match(/^(\d+)(.*)$/); return m ? m[1] + m[2].toUpperCase() : c.toUpperCase(); };

/* Нөхөх даалгаврын текстийн [ab] → нүдтэй үсэг */
function renderBlanks(html) {
  return String(html).replace(/\[([a-zA-Z]+)\]/g, (_, s) =>
    '<span class="blanks">' + s.split('').map(c => `<span class="blank">${c}</span>`).join('') + '</span>');
}
function fillLetterCount(q) {
  return q.answer.replace(/[^0-9]/g, '').length;
}
function fillGroups(q) { return q.answer.split(',').map(s => s.trim()); }

/* Нөхөх даалгаврын бичсэн хариулт → хэсэг бүрийн мөр.
   Шинэ формат: '60_,126_' (таслалаар, '_' = хоосон нүд). Хуучин формат: '60126' (үсэг бүрт нэг цифр). */
function fillParts(q, a) {
  a = String(a || '');
  const gs = fillGroups(q);
  if (a.includes(',')) { const p = a.split(','); return gs.map((_, k) => p[k] || ''); }
  if (gs.length === 1) return [a];
  let pos = 0;
  return gs.map(g => { const x = a.substr(pos, g.length); pos += g.length; return x; });
}
function fillShow(q, a) { return fillParts(q, a).map(p => p.replace(/_/g, '') || '·').join(','); }
function fillBlank(a) { return !String(a || '').replace(/[_,]/g, ''); }
/* Хоосон (будаагүй/бичээгүй) даалгаврын дугаарууд — задгай даалгаврыг тооцохгүй (багш оноо өгнө) */
function blankItems(qs, ans) { return (qs || []).map((q, i) => q.type !== 'open' && fillBlank(ans[i]) ? i + 1 : 0).filter(Boolean); }

/* Сонголтын үсэг: газарзүй зэрэг кирилл (А Б В Г) эсвэл латин (A B C D E). Дотооддоо үргэлж A–E хадгална. */
const CYR_L = 'АБВГД';
function optL(q, k) { return (q && q.lab ? q.lab : q && q.cyr ? CYR_L : LETTERS)[k] || ''; }
/* Хариултыг харуулах: сонгох → үсэг, задгай → «оноо/дээд» эсвэл ✍ (багш оруулаагүй), нөхөх → хэсгүүд */
function ansShow(q, a) {
  if (!q) return a || '–';
  if (q.type === 'mc') { const k = a ? LETTERS.indexOf(a) : -1; return k >= 0 ? optL(q, k) : (a || '–'); }
  if (q.type === 'open') return a === '' || a == null ? '✍' : a + '/' + fmtNum(+q.points);
  return fillShow(q, a);
}
function keyShow(q) { return q.type === 'mc' ? optL(q, LETTERS.indexOf(q.answer)) : q.type === 'open' ? 'задгай' : q.answer; }
const qSubject = q => (q && q.subject) || 'Физик';
const TYPE_NAME = { mc: 'Сонгох', fill: 'Нөхөх', open: 'Задгай' };
