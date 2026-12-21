/* Hub Uni : cours, livrables, calendrier, restants, tâches perso, synchro GitHub */
'use strict';

// ---------- Constantes ----------
const TYPES = {
  devoir:  { label: 'Devoir',  icon: '📝' },
  remise:  { label: 'Remise',  icon: '📤' },
  examen:  { label: 'Examen',  icon: '🎯' },
  lecture: { label: 'Lecture', icon: '📖' },
  perso:   { label: 'Perso',   icon: '✅' },
};
const RECUR = { none: 'Aucune', daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois' };
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const DOW = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam']; // semaine du dimanche au samedi
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const LS_DATA = 'hubuni.data', LS_CFG = 'hubuni.cfg', LS_UI = 'hubuni.ui';

// Congés hiver 2027 (calendrier ULaval) : semaine de lecture + Pâques
const OFF_H27 = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-26', '2027-03-29'];

const DEFAULT_DATA = () => ({
  version: 1,
  settings: { name: 'Méli', sessionStart: '2027-01-11', sessionWeeks: 15, offDays: OFF_H27, updatedAt: 0 },
  courses: [
    { id: 'gin3220', code: 'GIN-3220', name: 'Analyse des risques, fiabilité et maintenance', prof: 'Mustapha Nour El Fath', color: '#e5484d', session: 'H27', updatedAt: 0 },
    { id: 'bio1910', code: 'BIO-1910', name: 'Écologie et pollution', prof: 'François Marquis', color: '#30a46c', session: 'H27', updatedAt: 0 },
    { id: 'gif1003', code: 'GIF-1003', name: "Programmation avancée en C++ pour l'ingénierie", prof: 'Thierry Eude', color: '#3e63dd', session: 'H27', updatedAt: 0 },
    { id: 'gin3200', code: 'GIN-3200', name: 'Projets de conception de systèmes industriels', prof: 'Caroline Cloutier', color: '#f76b15', session: 'H27', updatedAt: 0 },
  ],
  items: [],
});

const ICONS = {
  calendrier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  cours: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5"/></svg>',
  restants: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="18" r="1.3"/></svg>',
  reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
};
// [clé, libellé, émoji, libellé court iPhone (si dans la barre du bas)]
const TABS = [['accueil', 'Tableau de bord', '🏠', 'Accueil'], ['calendrier', 'Calendrier', '🗓️', 'Calendrier'], ['cours', 'Cours', '📚', 'Cours'], ['restants', 'Évaluations', '⏳', 'Évaluations'], ['perso', 'Rappels', '✅', 'Rappels'], ['notes', 'Notes', '📊'], ['jeux', 'Défis du jour', '🧩'], ['reglages', 'Réglages', '⚙️', 'Réglages']];

// ---------- État ----------
let data = load(LS_DATA) || DEFAULT_DATA();
data.settings = { ...DEFAULT_DATA().settings, ...data.settings };
migrate();
function migrate() {
  // Les 4 cours de départ sont ceux de l'hiver 2027
  for (const c of data.courses) if (!c.session && ['gin3220', 'bio1910', 'gif1003', 'gin3200'].includes(c.id)) c.session = 'H27';
  // Une évaluation Brio est une remise ou un examen (les séances du plan restent des lectures)
  for (const i of data.items) if (i.source === 'brio' && i.type === 'devoir' && !String(i.id).startsWith('brio-mod-')) i.type = 'remise';
}
let cfg = load(LS_CFG) || { owner: 'Lika1023', repo: 'hub-uni-data', token: '' };
let ui = Object.assign({ tab: 'accueil', cal: 'mois', sel: null, filter: 'tout', courseId: null }, load(LS_UI) || {});
ui.sel = null; ui.courseId = null;

function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function saveLocal() { localStorage.setItem(LS_DATA, JSON.stringify(data)); }
function saveCfg() { localStorage.setItem(LS_CFG, JSON.stringify(cfg)); }
function saveUi() { localStorage.setItem(LS_UI, JSON.stringify({ tab: ui.tab, cal: ui.cal, filter: ui.filter, session: ui.session, dash: ui.dash, loadF: ui.loadF, rview: ui.rview, calHide: ui.calHide, newsTab: ui.newsTab })); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Dates (chaînes locales AAAA-MM-JJ) ----------
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
// Début de semaine = dimanche (nom historique « monday » gardé)
const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -x.getDay()); };
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const fmt = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
const fmtLong = (d) => `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS_L[d.getMonth()]}`;
const diffDays = (a, b) => Math.round((a - b) / 86400000);
const sel = () => (ui.sel ? parse(ui.sel) : today());

function rel(item) {
  if (!item.due) return { txt: 'sans date', cls: '' };
  const n = diffDays(parse(item.due), today());
  const t = item.time ? ' ' + item.time : '';
  if (item.done) return { txt: fmt(parse(item.due)), cls: '' };
  if (n < 0) return { txt: `retard ${-n} j`, cls: 'late' };
  if (n === 0) return { txt: "aujourd'hui" + t, cls: 'soon' };
  if (n === 1) return { txt: 'demain' + t, cls: 'soon' };
  if (n < 7) return { txt: `${DAYS[(parse(item.due).getDay() + 6) % 7].toLowerCase()}${t}`, cls: n <= 3 ? 'soon' : '' };
  return { txt: fmt(parse(item.due)), cls: '' };
}

function sessionWeek(d) {
  const s = monday(parse(data.settings.sessionStart));
  const w = Math.floor(diffDays(monday(d), s) / 7) + 1;
  return w >= 1 && w <= data.settings.sessionWeeks ? w : null;
}
// Calendrier universitaire : { start, end, label, kind: 'conge' | 'date' }
const calEntries = (s) => (data.settings.calendar || []).filter((e) => s >= e.start && s <= (e.end || e.start));
const isOff = (s) => (data.settings.offDays || []).includes(s) || calEntries(s).some((e) => e.kind === 'conge');
const CAL_EMO = [[/rel[aâ]che|lecture/i, '🏖️'], [/p[aâ]ques/i, '🐣'], [/no[eë]l|f[eê]tes/i, '🎄'], [/fin des examens|examens/i, '📝'], [/fin des cours|derni/i, '🏁'], [/d[ée]but|rentr/i, '🎒'], [/inscri|modif|abandon/i, '✍️'], [/paiement|frais|factur/i, '💳']];
const calIcon = (e) => (CAL_EMO.find(([r]) => r.test(e.label || '')) || [0, e.kind === 'conge' ? '🌴' : '📌'])[1];

// ---------- Accès données ----------
const ic = (t) => (data.settings.icons || {})[t] || TYPES[t]?.icon || '•';
// Émojis personnalisables (Réglages) : vide = aucun émoji
const EMO_LIST = [
  ...TABS.map(([k, l, e]) => ['nav.' + k, 'Menu · ' + l, e]),
  ['kpi.semaine', 'Tuile · À faire', '📌'], ['kpi.retard', 'Tuile · En retard', '⚠️'], ['kpi.fini', 'Tuile · Terminés', '🏆'],
  ['hello', 'Titre Bonjour', '☁️'], ['salut', 'Salut (menu)', '👋'],
  ['jeu.quiz', 'Défi · Quiz', '🧠'], ['jeu.cross', 'Défi · Mots croisés', '✏️'], ['jeu.word', 'Défi · Mot du jour', '🔤'],
];
const em = (k, d) => { const v = (data.settings.emo || {})[k]; return v === undefined ? d : v; };
const cname = (c) => (c && (c.short || c.name)) || '';

// ---------- Sessions (H27 = Hiver 2027, A26 = Automne 2026, E27 = Été 2027) ----------
const SNAME = { H: 'Hiver', E: 'Été', A: 'Automne' };
const sessLabel = (c) => (c && SNAME[c[0]] ? `${SNAME[c[0]]} 20${c.slice(1)}` : 'Sans session');
const sessKey = (c) => (c ? Number(c.slice(1)) * 10 + ({ H: 1, E: 2, A: 3 }[c[0]] || 0) : 0);
const allCourses = () => data.courses.filter((c) => !c.deleted);
function sessions() { return [...new Set(allCourses().map((c) => c.session || ''))].sort((a, b) => sessKey(b) - sessKey(a)); }
const inSess = (c) => ui.session === 'all' || (c.session || '') === ui.session;
const activeCourses = () => allCourses().filter(inSess);
const course = (id) => data.courses.find((c) => c.id === id && !c.deleted);
// Éléments visibles : tâches perso toujours, livrables seulement si leur cours est dans la session choisie
const live = () => data.items.filter((i) => !i.deleted && (!i.courseId || !course(i.courseId) || inSess(course(i.courseId))));
// Listes (Rappels) = calendriers perso, façon Apple
const DEF_LIST = { id: 'perso', name: 'Rappels', color: '#ff9500' };
const lists = () => { const l = data.settings.lists || []; return l.some((x) => x.id === 'perso') ? l : [DEF_LIST, ...l]; };
const listOf = (i) => lists().find((x) => x.id === (i.list || 'perso')) || DEF_LIST;
const colorOf = (i) => (course(i.courseId) || {}).color || (i.type === 'perso' || !i.courseId ? listOf(i).color : '') || '#8b95a7';
// Alertes : minutes avant l'échéance ('' = aucune, 'custom' = date précise dans remind)
const ALERTS = { '': 'Aucune', 0: "À l'heure", 5: '5 min avant', 15: '15 min avant', 30: '30 min avant', 60: '1 h avant', 120: '2 h avant', 1440: '1 jour avant', 2880: '2 jours avant', 10080: '1 semaine avant', custom: 'Date précise…' };
function alertTime(i) {
  if (i.alert === 'custom' || i.alert === undefined || i.alert === null || i.alert === '') return i.alert === '' ? null : i.remind || null;
  if (!i.due) return null;
  const [h, m] = (i.time || '09:00').split(':').map(Number), d = parse(i.due);
  d.setHours(h, m - Number(i.alert), 0, 0);
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
// Calendriers masqués (vue Calendrier)
let calF = false;
const calKey = (i) => (i.courseId && course(i.courseId) ? i.courseId : 'list:' + (i.list || 'perso'));
const calVis = (i) => !calF || !(ui.calHide || {})[calKey(i)];
// Évaluations = remises et examens (pas les séances/lectures, devoirs libres ni tâches perso)
const EVAL_TYPES = ['remise', 'examen'];
const isEval = (i) => EVAL_TYPES.includes(i.type);
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99');
const onDay = (s) => live().filter((i) => i.due === s && calVis(i)).sort((a, b) => a.done - b.done || byDue(a, b));

function touch() { saveLocal(); render(); scheduleSync(); }

function upsertItem(it) {
  it.updatedAt = now();
  const i = data.items.findIndex((x) => x.id === it.id);
  if (i >= 0) data.items[i] = it; else data.items.push(it);
}

function nextDate(due, recur) {
  const d = parse(due);
  if (recur === 'daily') return ymd(addDays(d, 1));
  if (recur === 'weekly') return ymd(addDays(d, 7));
  if (recur === 'monthly') { const x = new Date(d); x.setMonth(x.getMonth() + 1); return ymd(x); }
  return null;
}

function toggleDone(id) {
  const it = data.items.find((x) => x.id === id);
  if (!it) return;
  it.done = !it.done;
  it.doneAt = it.done ? now() : null;
  it.updatedAt = now();
  if (it.done && it.recur && it.recur !== 'none' && it.due && !it.spawned) {
    it.spawned = true;
    upsertItem({ ...it, id: uid(), due: nextDate(it.due, it.recur), done: false, spawned: false });
  }
  touch();
}

// Progression d'un cours : part de la pondération terminée (sinon part des éléments)
function progress(cid) {
  const all = live().filter((i) => i.courseId === cid && isEval(i));
  const w = all.reduce((s, i) => s + (Number(i.weight) || 0), 0);
  if (w > 0) return Math.round((all.filter((i) => i.done).reduce((s, i) => s + (Number(i.weight) || 0), 0) / w) * 100);
  return all.length ? Math.round((all.filter((i) => i.done).length / all.length) * 100) : 0;
}

// ---------- Composants ----------
function itemRow(i, opts = {}) {
  const c = course(i.courseId);
  const r = rel(i);
  const meta = [
    c && !opts.hideCourse ? `<span class="chip" style="--c:${c.color}">${esc(c.code)}</span>` : '',
    `<span>${ic(i.type) || ''} ${TYPES[i.type]?.label || ''}</span>`,
    i.weight ? `<span class="wpct">${esc(i.weight)} %</span>` : i.courseId && isEval(i) ? '<span class="wpct none">? %</span>' : '',
    i.remind || (i.recur && i.recur !== 'none') ? `<span>${esc(persoLabel(i))}</span>` : '',
  ].join('');
  return `<div class="item ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}">
    <button class="chk" data-toggle="${i.id}" aria-label="Terminé">${i.done ? '✓' : ''}</button>
    <div class="body"><div class="t" title="${esc(i.title)}">${esc(i.title)}</div><div class="meta">${meta}</div></div>
    ${opts.noDue ? (i.time ? `<div class="due">${esc(i.time)}</div>` : '') : `<div class="due ${r.cls}">${esc(r.txt)}</div>`}
  </div>`;
}

function hello(title, sub) {
  return `<div class="hello"><h1>${esc(title)}</h1><p>${sub}</p></div>`;
}

// ---------- Vue Calendrier ----------
function viewCalendrier() {
  const t = today(), d = sel();
  const w = sessionWeek(t);
  const thisWeek = live().filter((i) => !i.done && i.due && parse(i.due) >= monday(t) && parse(i.due) <= addDays(monday(t), 6) && i.type !== 'perso').length;
  const late = live().filter((i) => !i.done && i.due && parse(i.due) < t).length;
  const sub = [w ? `semaine ${w} sur ${data.settings.sessionWeeks}` : 'hors session', `${thisWeek} à remettre cette semaine`, late ? `<b style="color:var(--bad)">${late} en retard</b>` : ''].filter(Boolean).join(' · ');
  let h = '';

  const seg = `<div class="aseg">${[['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']].map(([m, n]) => `<button data-cal="${m}" class="${ui.cal === m ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  let label, body;
  calF = true;
  const ML = (x) => `<b>${MONTHS_L[x.getMonth()].replace(/^./, (c) => c.toUpperCase())}</b> ${x.getFullYear()}`;
  if (ui.cal === 'mois') {
    label = ML(d) + `<small>${sub}</small>`;
    body = monthGrid(d);
  } else if (ui.cal === 'semaine') {
    const s = monday(d), ws = sessionWeek(s);
    label = ML(addDays(s, 3)) + `<small>${ws ? `Semaine ${ws} · ` : ''}${thisWeek} à remettre${late ? ` · <span style="color:var(--bad)">${late} en retard</span>` : ''}</small>`;
    body = weekTimeline(s);
  } else {
    label = `<b>${d.getDate()} ${MONTHS_L[d.getMonth()]}</b> ${d.getFullYear()}<small>${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getDay()]}</small>`;
    body = dayTimeline(d);
  }
  const nav = `<div class="anav"><button data-nav="-1" aria-label="Précédent">‹</button><button data-nav="0" class="atoday">Aujourd'hui</button><button data-nav="1" aria-label="Suivant">›</button></div>`;
  calF = false;
  const cals = [...activeCourses().map((c) => [c.id, c.code, c.color]), ...lists().map((l) => ['list:' + l.id, l.name, l.color])];
  const chips = `<div class="acals">${cals.map(([k, n, c]) => `<button data-calhide="${esc(k)}" class="${(ui.calHide || {})[k] ? '' : 'on'}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('')}</div>`;
  const bar = `<div class="abar"><div class="alab">${label}</div>${seg}${nav}</div>${chips}`;
  h += ui.cal !== 'mois' ? `<div class="acal">${bar}${body}</div>` : `<div class="calwrap"><div class="acal">${bar}${body}</div><div class="stack calside">${eventsBox(d)}${todoBox()}${datesBox()}</div></div>`;
  return h;
}

function monthGrid(d) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  let cur = monday(first);
  const tS = ymd(today()), sS = ui.sel || tS;
  let h = `<div class="month"><div class="dow">${DOW.map((x) => `<div>${x}.</div>`).join('')}</div>`;
  for (let wk = 0; wk < 6; wk++) {
    if (wk > 3 && cur.getMonth() !== d.getMonth()) break;
    h += '<div class="wk">';
    for (let k = 0; k < 7; k++) {
      const s = ymd(cur), l = onDay(s);
      const cls = [cur.getMonth() !== d.getMonth() && 'out', s === tS && 'today', s === sS && 'sel', isOff(s) && 'off'].filter(Boolean).join(' ');
      const nd = cur.getDate() === 1 ? `${cur.getDate()} ${MONTHS[cur.getMonth()]}` : cur.getDate();
      const wkd = k === 0 || k === 6 ? ' wkd' : '';
      h += `<div class="cell ${cls}${wkd}" data-day="${s}"><span class="n">${nd}</span>
        <div class="dots">${calEntries(s).filter((e) => e.kind === 'date').map(() => '<i style="--c:#4f7cff"></i>').join('')}${l.slice(0, 6).map((i) => `<i style="--c:${colorOf(i)}"></i>`).join('')}</div>
        ${calEntries(s).map((e) => `<span class="tag cal" title="${esc(e.label)}">${esc(e.label)}</span>`).join('')}
        ${l.slice(0, 4).map((i) => i.time
          ? `<span class="tag tm ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}" title="${esc(i.title)}"><i></i><span>${esc(i.title)}</span><em>${esc(i.time.replace(':00', ' h').replace(':', ' h '))}</em></span>`
          : `<span class="tag ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}" title="${esc(i.title)}">${esc(i.title)}</span>`).join('')}
        ${l.length > 4 ? `<span class="tag more">${l.length - 4} de plus</span>` : ''}</div>`;
      cur = addDays(cur, 1);
    }
    h += '</div>';
  }
  return h + '</div>';
}

function weekGrid(start) {
  let h = '<div class="weekgrid">';
  for (let k = 0; k < 7; k++) {
    const d = addDays(start, k), s = ymd(d), l = onDay(s);
    h += `<div class="day ${s === ymd(today()) ? 'today' : ''}"><div class="dayh" data-day="${s}">${DOW[k]} <span>${fmt(d)}</span></div>
      ${calEntries(s).map((e) => `<div class="calline">${calIcon(e)} ${esc(e.label)}</div>`).join('')}
      ${l.length ? l.map((i) => itemRow(i, { noDue: true })).join('') : `<div class="empty">${isOff(s) ? 'Congé 🌴' : '·'}</div>`}</div>`;
  }
  return h + '</div>';
}

function eventsBox(d) {
  const l = onDay(ymd(d)).filter((i) => i.type !== 'perso');
  let h = `<div class="box"><span class="pill">événements</span><div style="font-size:12px;color:var(--mut);margin:8px 0 4px">${esc(fmtLong(d))}</div>`;
  for (const e of calEntries(ymd(d))) h += `<div class="ev" style="--c:#4f7cff"><div class="ic">${calIcon(e)}</div><div><b>${esc(e.label)}</b><small>${e.kind === 'conge' ? 'Congé' : 'Date importante'}${e.end ? ` · jusqu'au ${esc(fmt(parse(e.end)))}` : ''}</small></div></div>`;
  if (!l.length && calEntries(ymd(d)).length) return h + '</div>';
  if (!l.length) h += `<div class="empty" style="padding:6px 0">${isOff(ymd(d)) ? 'Congé 🌴' : 'Aucune remise ni examen.'}</div>`;
  for (const i of l) {
    const c = course(i.courseId);
    h += `<div class="ev" style="--c:${colorOf(i)}"><div class="ic">${ic(i.type) || '•'}</div><div style="flex:1;min-width:0">
      <b ${i.done ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${esc(i.title)}</b>
      <small>${[c && c.code, i.time && '🕑 ' + i.time, i.weight && i.weight + ' %'].filter(Boolean).map(esc).join(' · ')}</small>
      <a href="#" class="more" data-edit="${i.id}">détails</a></div></div>`;
  }
  return h + '</div>';
}

function datesBox() {
  const t = ymd(today());
  const l = (data.settings.calendar || []).filter((e) => (e.end || e.start) >= t).slice(0, 5);
  if (!l.length) return '';
  return `<div class="box"><span class="pill">dates importantes</span>${l.map((e) => {
    const n = diffDays(parse(e.start), today());
    return `<div class="ev" style="--c:#4f7cff;cursor:pointer" data-day="${e.start}"><div class="ic">${calIcon(e)}</div><div style="flex:1"><b>${esc(e.label)}</b>
      <small>${esc(fmt(parse(e.start)))}${e.end ? ' au ' + esc(fmt(parse(e.end))) : ''}${n > 0 ? ` · dans ${n} j` : n === 0 ? " · aujourd'hui" : ' · en cours'}</small></div></div>`;
  }).join('')}</div>`;
}

function todoBox() {
  const end = addDays(monday(today()), 6);
  const l = live().filter((i) => i.type === 'perso' && (!i.done || i.due === ymd(today())) && (!i.due || parse(i.due) <= end)).sort(byDue);
  let h = `<div class="box todo"><div class="boxh"><span class="pill">à faire</span><button class="plus" data-act="addPerso" aria-label="Ajouter une tâche">+</button></div>`;
  if (!l.length) h += '<div class="empty" style="padding:6px 0">Aucune tâche perso cette semaine.</div>';
  for (const i of l) {
    const r = rel(i);
    h += `<label><input type="checkbox" data-toggle="${i.id}" ${i.done ? 'checked' : ''}><span class="${i.done ? 'done' : ''}" style="flex:1">${esc(i.title)}</span><small class="due ${r.cls}" style="font-size:11.5px">${i.due ? esc(r.txt) : ''}</small></label>`;
  }
  return h + '</div>';
}

// ---------- Vue Cours ----------
function viewCours() {
  if (ui.courseId) return viewCoursDetail(course(ui.courseId));
  const t = today();
  let left = hello('Activité des cours', `${t.getDate()} ${MONTHS_L[t.getMonth()]} ${t.getFullYear()}`);
  activeCourses().forEach((c, k) => {
    const ev = live().filter((i) => i.courseId === c.id && isEval(i));
    const open = ev.filter((i) => !i.done).sort(byDue);
    const p = progress(c.id);
    left += `<div class="ccard" style="--c:${c.color}" data-course="${c.id}">
      <div class="code"><label class="swatch" title="Changer la couleur"><input type="color" data-colorfor="${c.id}" value="${esc(c.color)}"></label>${esc(c.code)}</div><div class="badge">${open.length}</div>
      <div><div class="name">${esc(cname(c))}</div><div class="sub">${[c.prof, open[0] && 'prochain : ' + rel(open[0]).txt].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div class="foot"><div class="ring sm" style="--p:${p};--c:${c.color}"><span>${p}%</span></div><span>${ev.length - open.length} sur ${ev.length} terminés</span><span class="go">voir →</span></div></div>`;
  });
  left += '<div class="btns" style="justify-content:flex-start"><button class="btn ghost" data-act="addCourse">+ ajouter un cours</button></div>';

  let right = '';

  const s = monday(t), counts = [];
  for (let k = 0; k < 7; k++) counts.push(onDay(ymd(addDays(s, k))).filter((i) => i.type !== 'perso'));
  const total = counts.flat().length, done = counts.flat().filter((i) => i.done).length, max = Math.max(1, ...counts.map((l) => l.length));
  right += `<div class="darkcard"><div class="l"><div class="k">Cette semaine</div><div class="v">${total - done} restant${total - done > 1 ? 's' : ''}</div>
    <small>${done} terminé${done > 1 ? 's' : ''} sur ${total}. Continue comme ça.</small></div>
    <div class="bars">${counts.map((l, k) => `<div><i><b style="height:${(l.length / max) * 100}%"></b></i><span>${DOW[k][0]}</span></div>`).join('')}</div></div>`;

  return `<div class="grid2"><div>${left}</div><div class="stack crside">${right}</div></div>`;
}

function viewCoursDetail(c) {
  if (!c) { ui.courseId = null; return viewCours(); }
  const mine = live().filter((i) => i.courseId === c.id).sort(byDue);
  const all = mine.filter(isEval);
  // À faire cette semaine (dimanche au samedi) : tout ce qui touche ce cours, séances comprises
  const s = monday(today()), e = addDays(s, 6);
  const week = mine.filter((i) => i.due && parse(i.due) >= s && parse(i.due) <= e).sort((a, b) => a.done - b.done || byDue(a, b));
  let h = `<div class="btns" style="justify-content:space-between;margin:0 0 12px"><button class="btn ghost" data-act="back">‹ cours</button>
    <button class="btn ghost" data-act="editCourse" data-id="${c.id}">modifier</button></div>
    <div class="ccard" style="--c:${c.color};cursor:default"><div class="code"><label class="swatch" title="Changer la couleur"><input type="color" data-colorfor="${c.id}" value="${esc(c.color)}"></label>${esc(c.code)}</div><div class="badge">${all.filter((i) => !i.done).length}</div>
    <div><div class="name">${esc(cname(c))}</div><div class="sub">${esc(c.prof || '')}</div></div>
    <div class="foot"><div class="bar"><i style="width:${progress(c.id)}%"></i></div><span>${progress(c.id)} % de la pondération</span></div></div>`;
  h += `<h2>📌 À faire cette semaine <small>${fmt(s)} au ${fmt(e)}</small></h2>`
    + (week.length ? `<div class="list">${week.map((i) => itemRow(i, { hideCourse: true })).join('')}</div>` : '<div class="panel"><p>Rien cette semaine pour ce cours 🌿</p></div>');
  for (const [t, label] of [['examen', 'Examens'], ['remise', 'Remises']]) {
    const l = all.filter((i) => i.type === t);
    if (l.length) h += `<h2>${ic(t)} ${label}</h2><div class="list">${l.map((i) => itemRow(i, { hideCourse: true })).join('')}</div>`;
  }
  if (!all.length) h += '<div class="panel"><p>Aucune remise ni examen pour ce cours.</p></div>';
  return h;
}

// ---------- Vue Évaluations : une colonne par cours ----------
function viewRestants() {
  const t = today();
  if (!EVAL_TYPES.includes(ui.filter)) ui.filter = 'tout';
  const all = live().filter((i) => EVAL_TYPES.includes(i.type) && (ui.filter === 'tout' || i.type === ui.filter));
  const open = all.filter((i) => !i.done);
  const nd = all.length - open.length, pc = all.length ? Math.round((nd / all.length) * 100) : 0;
  let h = hello('Évaluations', `${nd}/${all.length} terminées (${pc} %) · ${open.length} à faire`);
  h += `<div class="kprog"><i style="width:${pc}%"></i></div>`;
  h += '<div class="filters">' + ['tout', ...EVAL_TYPES].map((f) =>
    `<button data-filter="${f}" class="${ui.filter === f ? 'on' : ''}">${f === 'tout' ? 'Tout' : ic(f) + ' ' + TYPES[f].label}</button>`).join('')
    + `<button data-act="toggleDone" class="${ui.showDone ? 'on' : ''}" style="margin-left:auto">${ui.showDone ? '✓ ' : ''}terminées</button></div>`;
  const cols = activeCourses().map((c) => ({ c, l: all.filter((i) => i.courseId === c.id) }));
  h += '<div class="kanban">';
  for (const { c, l } of cols) {
    const show = l.filter((i) => ui.showDone || !i.done).sort((a, b) => a.done - b.done || byDue(a, b));
    const late = l.filter((i) => !i.done && i.due && parse(i.due) < t).length;
    h += `<section class="kcol" style="--c:${c.color}"><header ${c.id ? `data-course="${c.id}"` : ''}><div><b>${esc(c.code)}</b><small>${esc(cname(c))}</small></div>
      <span class="kcount" title="Terminées">${l.filter((i) => i.done).length}/${l.length}</span></header>
      <div class="kbar"><i style="width:${l.length ? Math.round((l.filter((i) => i.done).length / l.length) * 100) : 0}%"></i></div>
      ${late ? `<div class="klate">⏰ ${late} en retard</div>` : ''}
      <div class="kbody">${show.length ? show.map((i) => itemRow(i, { hideCourse: true })).join('') : '<div class="empty">Rien à faire 🎉</div>'}</div></section>`;
  }
  h += '</div>';
  if (!cols.length) h += '<div class="panel"><p>Aucun cours dans cette session.</p></div>';
  return h;
}

// ---------- Vue Réglages ----------
function viewReglages() {
  const s = data.settings;
  return hello('Réglages', 'synchro, session, sauvegarde') + `<div class="panel"><h3>🔄 Synchronisation iPhone + ordi</h3>
    <p>Tes données sont dans ton dépôt GitHub privé. Colle le même jeton sur chaque appareil.</p>
    <div class="row"><div><label>Compte</label><input id="cOwner" value="${esc(cfg.owner)}"></div>
    <div><label>Dépôt</label><input id="cRepo" value="${esc(cfg.repo)}"></div></div>
    <label>Jeton GitHub (fine-grained, Contents : Read and write)</label>
    <input id="cToken" type="password" value="${esc(cfg.token)}" placeholder="github_pat_…" autocomplete="off">
    <p id="syncInfo">${esc(syncState.msg)}</p>
    <div class="btns"><button class="btn" data-act="saveCfg">Enregistrer et synchroniser</button></div></div>

    <div class="panel"><h3>⬆️ Version ${APP_VERSION}</h3><p>Si une nouveauté n'apparaît pas, force la mise à jour.</p>
    <div class="btns"><button class="btn" data-act="forceUpdate">Forcer la mise à jour</button></div></div>

    <div class="panel"><h3>👤 Profil et session</h3>
    <div class="row"><div><label>Prénom affiché</label><input id="sName" value="${esc(s.name)}"></div>
    <div style="flex:0 0 110px"><label>Mascotte (émoji)</label><input id="sMasc" value="${esc(s.mascot || '🐳')}" maxlength="4"></div></div>
    <label>Image de mascotte</label><div class="mascrow"><div class="mmasc" style="display:grid!important">${mascot()}</div>
    <label class="btn ghost" style="margin:0;font-size:14px">Choisir une image<input id="mascFile" type="file" accept="image/*" hidden></label>
    ${s.mascotImg ? '<button class="btn ghost" data-act="delMascot">Retirer</button>' : ''}</div>
    <div class="row"><div><label>Début (lundi sem. 1)</label><input id="sStart" type="date" value="${esc(s.sessionStart)}"></div>
    <div><label>Nb de semaines</label><input id="sWeeks" type="number" min="1" max="20" value="${esc(s.sessionWeeks)}"></div></div>
    <label>Congés (AAAA-MM-JJ, séparés par des virgules)</label><textarea id="sOff" rows="2">${esc((s.offDays || []).join(', '))}</textarea>
    <div class="btns"><button class="btn" data-act="saveSession">Enregistrer</button></div></div>

    <div class="panel"><h3>🗓️ Calendrier universitaire</h3>
    <p>Dépose le PDF du calendrier : l'app repère les congés (hachurés) et les dates importantes (📌). Tu vérifies la liste avant d'enregistrer.</p>
    <div class="btns" style="justify-content:flex-start"><label class="btn" style="margin:0;text-transform:none;letter-spacing:0;font-size:15px;color:#fff">📄 Déposer le PDF<input id="calPdf" type="file" accept="application/pdf" hidden></label>
    <button class="btn ghost" data-act="addCal">+ ajouter une date</button></div>
    ${(s.calendar || []).length ? `<div class="list" style="margin-top:12px">${s.calendar.map((e, k) => `<div class="item" style="--c:${e.kind === 'conge' ? '#30a46c' : '#4f7cff'};cursor:default"><div class="body"><div class="t">${calIcon(e)} ${esc(e.label)}</div><div class="meta">${esc(e.start)}${e.end ? ' au ' + esc(e.end) : ''}</div></div><button class="chk" data-act="delCal" data-k="${k}" aria-label="Supprimer" style="color:var(--bad);border-color:var(--line)">✕</button></div>`).join('')}</div>
    <div class="btns"><button class="btn bad" data-act="clearCal">Tout effacer</button></div>` : ''}</div>

    <div class="panel"><h3>😀 Émojis</h3><p style="margin:0 0 6px;color:var(--mut);font-size:13px">Par type de tâche :</p>
    <div class="row" style="flex-wrap:wrap">${Object.entries(TYPES).map(([k, v]) => `<div style="flex:0 0 calc(20% - 8px);min-width:80px"><label>${v.label}</label><input class="emo" data-type="${k}" value="${esc(ic(k))}" maxlength="8" style="text-align:center;font-size:20px"></div>`).join('')}</div>
    <h3 style="margin-top:16px">Autres émojis <small style="font-weight:600;color:var(--mut)">(laisse vide pour n'en mettre aucun)</small></h3>
    <div class="emogrid">${EMO_LIST.map(([k, l, d]) => `<div><label>${esc(l)}</label><input class="emo2" data-k="${k}" value="${esc(em(k, d))}" placeholder="aucun" maxlength="8"></div>`).join('')}</div>
    <div class="btns"><button class="btn ghost" data-act="resetIcons">Par défaut</button><button class="btn" data-act="saveIcons">Enregistrer</button></div></div>

    <div class="panel"><h3>🧩 Extracteur Brio</h3>
    <p>Script Tampermonkey qui envoie tes évaluations Brio ici.</p>
    <div class="btns" style="justify-content:flex-start"><a class="btn ghost" href="brio.user.js" style="text-decoration:none">Installer le script</a></div></div>

    <div class="panel"><h3>💾 Sauvegarde</h3>
    <p>Export ou import d'un fichier JSON (secours, hors synchro).</p>
    <div class="btns"><button class="btn ghost" data-act="export">Exporter</button>
    <label class="btn ghost" style="margin:0;text-transform:none;letter-spacing:0;font-size:15px">Importer<input id="imp" type="file" accept="application/json" hidden></label></div></div>`;
}

// ---------- Rendu ----------
function shell() {
  const navBtns = TABS.map(([k, l, e]) => `<button data-tab="${k}"><span class="ne">${em('nav.' + k, e)}</span><span>${l}</span></button>`).join('');
  const mobBtns = TABS.filter((x) => x[3]).map(([k, , e, m]) => `<button data-tab="${k}"><span class="ne">${em('nav.' + k, e)}</span><span>${m}</span></button>`).join('');
  document.body.innerHTML = `<div class="shell">
    <aside class="side"><div class="me"><div class="masc" id="sideMasc"></div><b id="sideHello"></b><small>Prête pour la semaine ?</small></div>
      <select id="sessSel2" class="sess wide" aria-label="Session"></select>
      <nav class="sidenav">${navBtns}</nav><div class="sp"></div><div id="pomoSide"></div></aside>
    <div class="main">
      <header class="top"><div class="topl"><button id="syncBtn" class="sync" title="Synchroniser" aria-label="Synchroniser">⟳</button><select id="sessSel" class="sess mobsess" aria-label="Session"></select></div>
        <div class="acts"><button data-act="search" title="Rechercher" aria-label="Rechercher">🔍</button><button data-act="notifs" title="Notifications" aria-label="Notifications">🔔<span id="nb" class="nb" hidden></span></button><button data-act="add" class="deskonly" title="Ajouter" aria-label="Ajouter">➕</button></div></header>
      <main id="view"></main>
    </div></div>
    <button id="fab" class="fab" aria-label="Ajouter">+</button>
    <nav class="tabs">${mobBtns}</nav>
    <dialog id="dlg"><form id="dlgForm" method="dialog"></form></dialog>
    <div id="toast" class="toast"></div>`;
}

function render() {
  migrate();
  if (!ui.session || (ui.session !== 'all' && !sessions().includes(ui.session))) ui.session = sessions().includes('H27') ? 'H27' : (sessions()[0] ?? 'all');
  const views = { accueil: viewAccueil, calendrier: viewCalendrier, restants: viewRestants, cours: viewCours, perso: viewPerso, notes: viewNotes, jeux: viewJeux, reglages: viewReglages };
  if (!views[ui.tab]) ui.tab = 'accueil';
  $('#view').innerHTML = views[ui.tab]();
  afterRender();
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#fab').style.display = ui.tab === 'reglages' ? 'none' : '';
  const ss = sessions();
  for (const el of [$('#sessSel'), $('#sessSel2')]) {
    el.innerHTML = ss.map((c) => `<option value="${esc(c)}">🗓️ ${esc(sessLabel(c))}</option>`).join('') + '<option value="all">🗓️ Toutes les sessions</option>';
    el.value = ui.session;
  }
  const n = data.settings.name || '';
  $('#sideMasc').innerHTML = mascot(); $('#sideHello').textContent = `Salut ${n} ! ${em('salut', '👋')}`.trim();
  TABS.forEach(([k, , e]) => document.querySelectorAll(`.sidenav [data-tab="${k}"] .ne, .tabs [data-tab="${k}"] .ne`).forEach((x) => (x.textContent = em('nav.' + k, e))));
  renderPomo(); checkReminders();
  saveUi();
}

// ---------- Formulaires ----------
function openItem(id, preset = {}) {
  const dlg = $('#dlg'), form = $('#dlgForm');
  const ex = id && data.items.find((x) => x.id === id);
  const it = ex ? { ...ex } : { id: uid(), type: 'devoir', title: '', courseId: ui.courseId || '', due: ui.sel || ymd(today()), time: '', weight: '', notes: '', done: false, recur: 'none', ...preset };
  const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
  const courses = { '': 'Aucun (perso)', ...Object.fromEntries(activeCourses().map((c) => [c.id, c.code + ' · ' + c.name])) };
  form.innerHTML = `<h3>${ex ? 'Modifier' : 'Ajouter'}</h3>
    <div class="fgrid">
    <div class="f wide"><label>Titre</label><input name="title" required value="${esc(it.title)}" placeholder="TP2, examen intra…"></div>
    <div class="f"><label>Type</label><select name="type">${opts(Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, ic(k) + ' ' + v.label])), it.type)}</select></div>
    <div class="f"><label>Cours ou liste</label><select name="courseId" class="csel" style="--c:${colorOf(it)}">${courseOptions(it.courseId || '', 'x', it)}</select></div>
    <div class="f"><label>Date</label><input name="due" type="date" value="${esc(it.due)}"></div>
    <div class="f"><label>Heure</label><input name="time" type="time" value="${esc(it.time)}"></div>
    <div class="f evalOnly"><label>Pondération (%)</label><input name="weight" type="number" min="0" max="100" step="0.5" value="${esc(it.weight)}"></div>
    ${it.type !== 'perso' ? `<div class="f evalOnly"><label>Note obtenue (%)</label><input name="grade" type="number" min="0" max="100" step="0.1" value="${esc(it.grade ?? '')}"></div>` : ''}
    <div class="f"><label>Récurrence</label><select name="recur">${opts(RECUR, it.recur || 'none')}</select></div>
    <div class="f"><label>Alerte</label><select name="alert">${Object.entries(ALERTS).map(([k, l]) => `<option value="${k}" ${String(it.alert ?? (it.remind ? 'custom' : it.type === 'perso' && it.time ? '0' : '')) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="f fcustom"><label>Date de l'alerte</label><input name="remind" type="datetime-local" value="${esc(it.remind || '')}"></div>
    <div class="f fflag"><label>Drapeau · priorité</label><div class="fprio"><label class="flagck"><input type="checkbox" name="flag" ${it.flag ? 'checked' : ''}> 🚩</label><select name="prio">${['Aucune', '! Basse', '!! Moyenne', '!!! Haute'].map((l, k) => `<option value="${k}" ${Number(it.prio || 0) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="f wide"><label>Notes</label><textarea name="notes" rows="2">${esc(it.notes)}</textarea></div>
    </div>
    ${it.url ? `<a class="linkbrio" href="${esc(it.url)}" target="_blank" rel="noopener">↗ Ouvrir dans Brio</a>` : ''}
    <div class="btns">${ex ? '<button type="button" class="btn bad" data-act="del">Supprimer</button>' : ''}<span class="sp"></span>
    <button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn" value="ok">Enregistrer</button></div>`;
  form.onchange = (e) => { if (e.target.name === 'courseId') e.target.style.setProperty('--c', e.target.value.startsWith('list:') ? listOf({ list: e.target.value.slice(5) }).color : (course(e.target.value) || {}).color || '#8b95a7'); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(form);
    for (const k of ['title', 'type', 'courseId', 'due', 'time', 'notes', 'recur', 'remind', 'alert']) it[k] = (f.get(k) || '').trim();
    if (it.alert !== 'custom') it.remind = '';
    it.flag = f.get('flag') === 'on'; it.prio = Number(f.get('prio') || 0);
    if (it.courseId.startsWith('list:')) { it.list = it.courseId.slice(5); it.courseId = ''; }
    if (f.has('grade')) it.grade = f.get('grade') === '' ? '' : Number(f.get('grade'));
    it.weight = f.get('weight') ? Number(f.get('weight')) : '';
    if (!it.courseId) it.courseId = null;
    upsertItem(it); dlg.close(); touch();
  };
  form.onclick = (e) => {
    const a = e.target.dataset.act;
    if (a === 'cancel') dlg.close();
    if (a === 'del' && confirm('Supprimer ?')) { it.deleted = true; upsertItem(it); dlg.close(); touch(); }
  };
  dlg.showModal();
}

function openCourse(id) {
  const dlg = $('#dlg'), form = $('#dlgForm');
  const ex = id && course(id);
  const c = ex ? { ...ex } : { id: uid(), code: '', name: '', prof: '', color: '#7c9cff', session: ui.session === 'all' ? '' : ui.session };
  form.innerHTML = `<h3>${ex ? 'Modifier le cours' : 'Nouveau cours'}</h3>
    <div class="row"><div><label>Sigle</label><input name="code" required value="${esc(c.code)}" placeholder="GIN-1000"></div>
    <div style="flex:0 0 90px"><label>Couleur</label><input name="color" type="color" value="${esc(c.color)}"></div></div>
    <div class="row"><div><label>Nom complet</label><input name="name" required value="${esc(c.name)}"></div>
    <div style="flex:0 0 38%"><label>Nom court (affiché)</label><input name="short" value="${esc(c.short || '')}" placeholder="ex. Risques" maxlength="40"></div></div>
    <div class="row"><div><label>Enseignant·e</label><input name="prof" value="${esc(c.prof)}"></div>
    <div style="flex:0 0 110px"><label>Session</label><input name="session" value="${esc(c.session || '')}" placeholder="H27" list="sessList" pattern="[HEAhea]\\d{2}" title="H27 = Hiver 2027, E27 = Été 2027, A26 = Automne 2026"></div></div>
    <datalist id="sessList">${sessions().filter(Boolean).map((x) => `<option value="${esc(x)}">${esc(sessLabel(x))}</option>`).join('')}</datalist>
    <div class="btns">${ex ? '<button type="button" class="btn bad" data-act="del">Supprimer</button>' : ''}<span class="sp"></span>
    <button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn">Enregistrer</button></div>`;
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(form);
    for (const k of ['code', 'name', 'short', 'prof', 'color', 'session']) c[k] = (f.get(k) || '').trim();
    c.session = c.session.toUpperCase();
    c.updatedAt = now();
    const i = data.courses.findIndex((x) => x.id === c.id);
    if (i >= 0) data.courses[i] = c; else data.courses.push(c);
    dlg.close(); touch();
  };
  form.onclick = (e) => {
    const a = e.target.dataset.act;
    if (a === 'cancel') dlg.close();
    if (a === 'del' && confirm('Supprimer ce cours ? Ses livrables restent, sans cours.')) {
      c.deleted = true; c.updatedAt = now();
      data.courses[data.courses.findIndex((x) => x.id === c.id)] = c;
      ui.courseId = null; dlg.close(); touch();
    }
  };
  dlg.showModal();
}

// ---------- Événements ----------
function moveSel(dir) {
  if (dir === 0) { ui.sel = null; return; }
  const d = sel();
  if (ui.cal === 'mois') ui.sel = ymd(new Date(d.getFullYear(), d.getMonth() + dir, 1));
  else ui.sel = ymd(addDays(d, ui.cal === 'semaine' ? 7 * dir : dir));
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const dlg = $('#dlg');
    if (e.target.closest('.swatch')) return;
    if (e.target.closest('select,input:not([type=checkbox])')) return;
    const t = e.target.closest('[data-toggle],[data-edit],[data-tab],[data-nav],[data-cal],[data-day],[data-filter],[data-course],[data-act],[data-dash],[data-rview],[data-calhide],[data-wk],[data-loadf],[data-loadoff],[data-lwk],[data-mini],[data-mday],[data-calgo],[data-week],[data-newscat],[data-newstab],[data-game],[data-qa],[data-key],[data-cw],[data-cwgo]');
    if (!t || dlg.contains(t)) return;
    const d = t.dataset;
    if (gameClick(t, d)) { e.preventDefault(); return; }
    if (!d.toggle && !d.edit && extraClick(t, d)) { e.preventDefault(); return; }
    if (d.toggle) { e.stopPropagation(); if (t.tagName !== 'INPUT') e.preventDefault(); return toggleDone(d.toggle); }
    if (d.edit) { e.preventDefault(); return openItem(d.edit); }
    if (d.tab) { ui.tab = d.tab; ui.courseId = null; ui.game = null; window.scrollTo(0, 0); return render(); }
    if (d.nav !== undefined) { e.preventDefault(); moveSel(Number(d.nav)); return render(); }
    if (d.cal) { ui.cal = d.cal; return render(); }
    if (d.day) { if (ui.sel === d.day && ui.cal === 'mois') ui.cal = 'jour'; ui.sel = d.day; return render(); }
    if (d.filter) { ui.filter = d.filter; return render(); }
    if (d.course) { ui.tab = 'cours'; ui.courseId = d.course; window.scrollTo(0, 0); return render(); }
    switch (d.act) {
      case 'back': ui.courseId = null; return render();
      case 'forceUpdate': return forceUpdate();
      case 'toggleDone': ui.showDone = !ui.showDone; return render();
      case 'addCourse': return openCourse();
      case 'editCourse': return openCourse(d.id);
      case 'addPerso': return openItem(null, { type: 'perso', courseId: '', list: (ui.rview || '').startsWith('list:') ? ui.rview.slice(5) : 'perso', due: ymd(today()), alert: '' });
      case 'addList': return openList();
      case 'editList': return openList(d.id);
      case 'feedSeen': localStorage.setItem('hubuni.feedSeen', String(Date.now())); return render();
      case 'saveCfg':
        cfg = { owner: $('#cOwner').value.trim(), repo: $('#cRepo').value.trim(), token: $('#cToken').value.trim() };
        saveCfg(); return sync(true);
      case 'saveSession':
        data.settings = {
          ...data.settings,
          name: $('#sName').value.trim(),
          mascot: $('#sMasc').value.trim() || '🐳',
          sessionStart: $('#sStart').value,
          sessionWeeks: Number($('#sWeeks').value) || 15,
          offDays: $('#sOff').value.split(/[\s,;]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)),
          updatedAt: now(),
        };
        toast('Enregistré'); return touch();
      case 'export': return exportJson();
      case 'saveIcons': {
        const icons = {};
        document.querySelectorAll('.emo').forEach((x) => { if (x.value.trim()) icons[x.dataset.type] = x.value.trim(); });
        const emo = {};
        document.querySelectorAll('.emo2').forEach((x) => { const d = (EMO_LIST.find((e) => e[0] === x.dataset.k) || [])[2]; const v = x.value.trim(); if (v !== d) emo[x.dataset.k] = v; });
        data.settings = { ...data.settings, icons, emo, updatedAt: now() };
        toast('Émojis enregistrés'); return touch();
      }
      case 'addCal': return reviewCalendar([{ start: ymd(today()), end: '', label: '', kind: 'date' }], 'Ajouter une date');
      case 'delCal': {
        const cal = [...(data.settings.calendar || [])]; cal.splice(Number(d.k), 1);
        data.settings = { ...data.settings, calendar: cal, updatedAt: now() }; return touch();
      }
      case 'clearCal':
        if (!confirm('Effacer tout le calendrier universitaire ?')) return;
        data.settings = { ...data.settings, calendar: [], updatedAt: now() }; return touch();
      case 'resetIcons': data.settings = { ...data.settings, icons: {}, emo: {}, updatedAt: now() }; toast('Émojis par défaut'); return touch();
    }
  });
  // Évite qu'un défilement à la molette change une note sans le vouloir
  document.addEventListener('wheel', (e) => { if (e.target.matches?.('input[type=number]') && document.activeElement === e.target) e.target.blur(); }, { passive: true });
  document.addEventListener('change', (e) => {
    if (extraChange(e.target)) return;
    if (e.target.id === 'imp') importJson(e.target.files[0]);
    if (e.target.id === 'calPdf' && e.target.files[0]) importCalendarPdf(e.target.files[0]);
    if (e.target.dataset.colorfor) {
      const c = data.courses.find((x) => x.id === e.target.dataset.colorfor);
      if (c) { c.color = e.target.value; c.updatedAt = now(); touch(); }
    }
  });
  $('#fab').onclick = () => (ui.tab === 'perso' ? openItem(null, { type: 'perso', courseId: '', due: ymd(today()) }) : openItem());
  $('#syncBtn').onclick = () => sync(true);
  $('#sessSel').onchange = $('#sessSel2').onchange = (e) => { ui.session = e.target.value; ui.courseId = null; render(); };
}

async function importCalendarPdf(file) {
  toast('Lecture du PDF…');
  try {
    const found = parseCalendarLines(await readPdfLines(file));
    if (!found.length) return toast('Aucune date trouvée dans ce PDF');
    reviewCalendar(found, `${found.length} dates trouvées`);
  } catch (err) { toast('PDF illisible : ' + err.message); }
}

// Fenêtre de vérification : cocher, corriger le libellé, le type et les dates
function reviewCalendar(list, title) {
  const dlg = $('#dlg'), form = $('#dlgForm');
  form.innerHTML = `<h3>${esc(title)}</h3><p style="color:var(--mut);font-size:13px;margin:0 0 8px">Décoche ce qui ne t'intéresse pas, corrige au besoin.</p>
    ${list.map((e, k) => `<div class="calrev" data-k="${k}">
      <input type="checkbox" class="on" checked>
      <div style="flex:1;min-width:0"><input class="lb" value="${esc(e.label)}" placeholder="Libellé" required>
      <div class="row" style="margin-top:6px"><input class="st" type="date" value="${esc(e.start)}"><input class="en" type="date" value="${esc(e.end)}" title="Fin (facultatif)">
      <select class="kd"><option value="date" ${e.kind === 'date' ? 'selected' : ''}>📌 Date</option><option value="conge" ${e.kind === 'conge' ? 'selected' : ''}>🌴 Congé</option></select></div></div></div>`).join('')}
    <div class="btns"><span class="sp"></span><button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn">Enregistrer</button></div>`;
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const add = [...form.querySelectorAll('.calrev')].filter((r) => r.querySelector('.on').checked).map((r) => ({
      start: r.querySelector('.st').value, end: r.querySelector('.en').value, label: r.querySelector('.lb').value.trim(), kind: r.querySelector('.kd').value,
    })).filter((e) => e.start && e.label);
    const map = new Map((data.settings.calendar || []).map((e) => [e.start + '|' + e.label, e]));
    add.forEach((e) => map.set(e.start + '|' + e.label, e));
    data.settings = { ...data.settings, calendar: [...map.values()].sort((a, b) => a.start.localeCompare(b.start)), updatedAt: now() };
    dlg.close(); toast(`${add.length} date(s) enregistrée(s)`); touch();
  };
  form.onclick = (ev) => { if (ev.target.dataset.act === 'cancel') dlg.close(); };
  dlg.showModal();
}

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

function exportJson() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `hub-uni-${ymd(today())}.json`; a.click();
}
async function importJson(file) {
  try { data = merge(data, JSON.parse(await file.text())); toast('Importé'); touch(); } catch { toast('Fichier invalide'); }
}

// ---------- Fusion (dernier modifié gagne, par élément) ----------
function mergeList(a = [], b = []) {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b) { const y = m.get(x.id); if (!y || (x.updatedAt || 0) > (y.updatedAt || 0)) m.set(x.id, x); }
  return [...m.values()];
}
function merge(local, remote) {
  return {
    version: 1,
    settings: (remote.settings?.updatedAt || 0) > (local.settings?.updatedAt || 0) ? remote.settings : local.settings,
    courses: mergeList(local.courses, remote.courses),
    items: mergeList(local.items, remote.items),
    study: mergeList(local.study, remote.study),
    games: mergeList(local.games, remote.games),
    feed: mergeList(local.feed, remote.feed).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200),
  };
}

// ---------- Synchro GitHub (API Contents) ----------
const syncState = { sha: null, busy: false, again: false, msg: 'Pas encore synchronisé.' };
const FILE = 'data.json';
function toB64(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function fromB64(b) { const bin = atob(b.replace(/\n/g, '')); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); }

async function gh(method, body) {
  const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${FILE}`, {
    method, cache: 'no-store',
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r;
}

function setSyncUi(state, msg) {
  const b = $('#syncBtn');
  b.classList.toggle('spin', state === 'busy');
  b.classList.toggle('err', state === 'err');
  if (msg) { syncState.msg = msg; const p = $('#syncInfo'); if (p) p.textContent = msg; }
}

let syncTimer;
function scheduleSync() { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(false), 1500); }

async function sync(manual) {
  if (!cfg.token) { if (manual) { ui.tab = 'reglages'; render(); toast('Ajoute ton jeton GitHub'); } return; }
  if (syncState.busy) { syncState.again = true; return; }
  syncState.busy = true; setSyncUi('busy');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const g = await gh('GET');
      let remote = null, sha = null;
      if (g.status === 200) { const j = await g.json(); sha = j.sha; remote = JSON.parse(fromB64(j.content)); }
      else if (g.status !== 404) throw new Error(g.status === 401 ? 'Jeton invalide ou expiré' : `GitHub ${g.status}`);
      const merged = remote ? merge(data, remote) : data;
      const changed = !remote || JSON.stringify(merged) !== JSON.stringify(remote);
      data = merged; saveLocal();
      if (!changed) break;
      const p = await gh('PUT', { message: `Synchro ${new Date().toISOString()}`, content: toB64(JSON.stringify(merged, null, 1)), ...(sha ? { sha } : {}) });
      if (p.ok) break;
      if (p.status === 404 || p.status === 403) throw new Error(`Dépôt « ${cfg.owner}/${cfg.repo} » introuvable, ou le jeton n'y a pas accès en écriture (${p.status})`);
      if (p.status !== 409 && p.status !== 422) throw new Error(`Écriture refusée (${p.status})`);
    }
    const t = new Date();
    setSyncUi('ok', `Synchronisé à ${pad(t.getHours())}:${pad(t.getMinutes())}.`);
    if (manual) toast('Synchronisé');
    if (!$("#dlg").open && ui.tab !== 'reglages') render();
  } catch (err) {
    setSyncUi('err', 'Erreur : ' + err.message);
    if (manual) toast('Erreur : ' + err.message);
  } finally {
    syncState.busy = false;
    if (syncState.again) { syncState.again = false; sync(false); }
  }
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(false); });

// ---------- Démarrage ----------
const APP_VERSION = '40';
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  // Nouvelle version installée : on recharge une fois
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && navigator.serviceWorker.controller) { reloaded = true; location.reload(); } });
}
async function forceUpdate() {
  toast('Mise à jour…');
  try {
    for (const r of (await navigator.serviceWorker?.getRegistrations()) || []) await r.unregister();
    for (const k of (await caches?.keys()) || []) await caches.delete(k);
  } catch { /* rien */ }
  location.reload();
}
shell();
bindEvents();
render();
sync(false);
loadNews(true);
loadSports();
