/* Hub Uni, brique 1 : cours, livrables, semaine, restants, tâches perso, synchro GitHub */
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
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const LS_DATA = 'hubuni.data', LS_CFG = 'hubuni.cfg';

const DEFAULT_DATA = () => ({
  version: 1,
  settings: { sessionStart: '2027-01-11', sessionWeeks: 15, updatedAt: 0 },
  courses: [
    { id: 'gin3220', code: 'GIN-3220', name: 'Analyse des risques, fiabilité et maintenance', prof: 'Mustapha Nour El Fath', color: '#e5484d', updatedAt: 0 },
    { id: 'bio1910', code: 'BIO-1910', name: 'Écologie et pollution', prof: 'François Marquis', color: '#30a46c', updatedAt: 0 },
    { id: 'gif1003', code: 'GIF-1003', name: "Programmation avancée en C++ pour l'ingénierie", prof: 'Thierry Eude', color: '#3e63dd', updatedAt: 0 },
    { id: 'gin3200', code: 'GIN-3200', name: 'Projets de conception de systèmes industriels', prof: 'Caroline Cloutier', color: '#f76b15', updatedAt: 0 },
  ],
  items: [],
});

// ---------- État ----------
let data = load(LS_DATA) || DEFAULT_DATA();
let cfg = load(LS_CFG) || { owner: 'Lika1023', repo: 'hub-uni-data', token: '' };
let ui = { tab: 'semaine', weekOffset: 0, filter: 'tout', courseId: null };

function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function saveLocal() { localStorage.setItem(LS_DATA, JSON.stringify(data)); }
function saveCfg() { localStorage.setItem(LS_CFG, JSON.stringify(cfg)); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => Date.now();
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Dates (chaînes locales AAAA-MM-JJ) ----------
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const fmt = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
const diffDays = (a, b) => Math.round((a - b) / 86400000);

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

// ---------- Accès données ----------
const live = () => data.items.filter((i) => !i.deleted);
const course = (id) => data.courses.find((c) => c.id === id && !c.deleted);
const colorOf = (i) => (course(i.courseId) || {}).color || '#8b8d98';
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99');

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
  it.updatedAt = now();
  // Récurrence : à la complétion, crée l'occurrence suivante (une seule fois)
  if (it.done && it.recur && it.recur !== 'none' && it.due && !it.spawned) {
    it.spawned = true;
    upsertItem({ ...it, id: uid(), due: nextDate(it.due, it.recur), done: false, spawned: false });
  }
  touch();
}

// ---------- Rendu ----------
function itemRow(i, opts = {}) {
  const c = course(i.courseId);
  const r = rel(i);
  const meta = [
    c && !opts.hideCourse ? `<span class="chip" style="--c:${c.color}">${esc(c.code)}</span>` : '',
    `<span>${TYPES[i.type]?.icon || ''} ${TYPES[i.type]?.label || ''}</span>`,
    i.weight ? `<span>${esc(i.weight)} %</span>` : '',
    i.recur && i.recur !== 'none' ? '<span>🔁</span>' : '',
  ].join('');
  return `<div class="item ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}">
    <button class="chk" data-toggle="${i.id}" aria-label="Terminé">${i.done ? '✓' : ''}</button>
    <div class="body"><div class="t">${esc(i.title)}</div><div class="meta">${meta}</div></div>
    <div class="due ${r.cls}">${esc(opts.noDue ? (i.time || '') : r.txt)}</div>
  </div>`;
}

function viewSemaine() {
  const start = addDays(monday(today()), ui.weekOffset * 7);
  const end = addDays(start, 6);
  const w = sessionWeek(start);
  const items = live();
  let h = `<div class="weekbar">
    <button class="navbtn" data-week="-1">‹</button>
    <div style="text-align:center"><b>${w ? `Semaine ${w} / ${data.settings.sessionWeeks}` : 'Hors session'}</b>
    <small>${fmt(start)} au ${fmt(end)}${ui.weekOffset ? ' · <a href="#" data-week="0">aujourd\'hui</a>' : ''}</small></div>
    <button class="navbtn" data-week="1">›</button></div>`;

  if (ui.weekOffset === 0) {
    const late = items.filter((i) => !i.done && i.due && parse(i.due) < start).sort(byDue);
    if (late.length) h += `<h2>⚠️ En retard</h2><div class="list">${late.map((i) => itemRow(i)).join('')}</div>`;
  }
  for (let k = 0; k < 7; k++) {
    const d = addDays(start, k), s = ymd(d);
    const list = items.filter((i) => i.due === s).sort((a, b) => a.done - b.done || byDue(a, b));
    const isToday = s === ymd(today());
    h += `<div class="day ${isToday ? 'today' : ''}"><div class="dayh">${DAYS[k]} <span>${fmt(d)}</span></div>
      ${list.length ? list.map((i) => itemRow(i, { noDue: true })).join('') : '<div class="empty">Rien de prévu</div>'}</div>`;
  }
  return h;
}

function viewRestants() {
  const open = live().filter((i) => !i.done);
  const t = today(), wkEnd = addDays(monday(t), 6), nxEnd = addDays(wkEnd, 7);
  // Tableau de bord par cours
  let h = '<div class="stats">';
  for (const c of data.courses.filter((c) => !c.deleted)) {
    const l = open.filter((i) => i.courseId === c.id).sort(byDue);
    h += `<div class="stat" style="--c:${c.color}" data-course="${c.id}"><small>${esc(c.code)}</small><b>${l.length}</b>
      <small>${l[0] ? 'Proch. : ' + esc(rel(l[0]).txt) : 'Rien à faire 🎉'}</small></div>`;
  }
  const perso = open.filter((i) => !i.courseId).length;
  h += `<div class="stat" style="--c:#8b8d98"><small>Perso</small><b>${perso}</b><small>tâches</small></div></div>`;

  h += '<div class="filters">' + ['tout', ...Object.keys(TYPES)].map((f) =>
    `<button data-filter="${f}" class="${ui.filter === f ? 'on' : ''}">${f === 'tout' ? 'Tout' : TYPES[f].icon + ' ' + TYPES[f].label}</button>`).join('') + '</div>';

  const list = open.filter((i) => ui.filter === 'tout' || i.type === ui.filter).sort(byDue);
  const groups = [
    ['⚠️ En retard', (i) => i.due && parse(i.due) < t],
    ['Cette semaine', (i) => i.due && parse(i.due) >= t && parse(i.due) <= wkEnd],
    ['Semaine prochaine', (i) => i.due && parse(i.due) > wkEnd && parse(i.due) <= nxEnd],
    ['Plus tard', (i) => i.due && parse(i.due) > nxEnd],
    ['Sans date', (i) => !i.due],
  ];
  let any = false;
  for (const [name, fn] of groups) {
    const g = list.filter(fn);
    if (!g.length) continue;
    any = true;
    h += `<h2>${name} · ${g.length}</h2><div class="list">${g.map((i) => itemRow(i)).join('')}</div>`;
  }
  if (!any) h += '<div class="panel"><p>Rien à faire. Ajoute un livrable avec le bouton +.</p></div>';
  return h;
}

function viewCours() {
  if (ui.courseId) return viewCoursDetail(course(ui.courseId));
  let h = '';
  for (const c of data.courses.filter((c) => !c.deleted)) {
    const all = live().filter((i) => i.courseId === c.id);
    const done = all.filter((i) => i.done).length;
    const pct = all.length ? Math.round((done / all.length) * 100) : 0;
    h += `<div class="course" style="--c:${c.color}" data-course="${c.id}">
      <div class="code">${esc(c.code)}</div><div class="name">${esc(c.name)}</div>
      <div class="sub">${esc(c.prof || '')} · ${all.length - done} restant(s) sur ${all.length}</div>
      <div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }
  h += '<div class="btns"><button class="btn ghost" data-act="addCourse">+ Ajouter un cours</button></div>';
  return h;
}

function viewCoursDetail(c) {
  if (!c) { ui.courseId = null; return viewCours(); }
  const all = live().filter((i) => i.courseId === c.id).sort(byDue);
  let h = `<div class="weekbar"><button class="navbtn" data-act="back">‹ Cours</button>
    <button class="navbtn" data-act="editCourse" data-id="${c.id}">Modifier</button></div>
    <div class="course" style="--c:${c.color};cursor:default"><div class="code">${esc(c.code)}</div>
    <div class="name">${esc(c.name)}</div><div class="sub">${esc(c.prof || '')}</div></div>`;
  for (const [t, label] of [['examen', '🎯 Examens'], ['devoir', '📝 Devoirs'], ['remise', '📤 Remises'], ['lecture', '📖 Lectures'], ['perso', '✅ Autres']]) {
    const l = all.filter((i) => i.type === t);
    if (l.length) h += `<h2>${label}</h2><div class="list">${l.map((i) => itemRow(i, { hideCourse: true })).join('')}</div>`;
  }
  if (!all.length) h += '<div class="panel"><p>Aucun livrable pour ce cours.</p></div>';
  return h;
}

function viewReglages() {
  const s = data.settings;
  return `<div class="panel"><h3>🔄 Synchronisation iPhone + ordi</h3>
    <p>Tes données sont stockées dans ton dépôt GitHub privé. Colle le même jeton sur chaque appareil.</p>
    <div class="row"><div><label>Compte</label><input id="cOwner" value="${esc(cfg.owner)}"></div>
    <div><label>Dépôt</label><input id="cRepo" value="${esc(cfg.repo)}"></div></div>
    <label>Jeton GitHub (fine-grained, Contents : Read and write)</label>
    <input id="cToken" type="password" value="${esc(cfg.token)}" placeholder="github_pat_…" autocomplete="off">
    <p id="syncInfo">${esc(syncState.msg)}</p>
    <div class="btns"><button class="btn" data-act="saveCfg">Enregistrer et synchroniser</button></div></div>

    <div class="panel"><h3>📆 Session</h3>
    <div class="row"><div><label>Début (lundi semaine 1)</label><input id="sStart" type="date" value="${esc(s.sessionStart)}"></div>
    <div><label>Nb de semaines</label><input id="sWeeks" type="number" min="1" max="20" value="${esc(s.sessionWeeks)}"></div></div>
    <div class="btns"><button class="btn" data-act="saveSession">Enregistrer</button></div></div>

    <div class="panel"><h3>💾 Sauvegarde</h3>
    <p>Export ou import d'un fichier JSON (secours, hors synchro).</p>
    <div class="btns"><button class="btn ghost" data-act="export">Exporter</button>
    <label class="btn ghost" style="margin:0;color:var(--txt);font-size:16px">Importer<input id="imp" type="file" accept="application/json" hidden></label></div></div>`;
}

function render() {
  const views = { semaine: viewSemaine, restants: viewRestants, cours: viewCours, reglages: viewReglages };
  const titles = { semaine: 'Ma semaine', restants: 'Restants', cours: 'Mes cours', reglages: 'Réglages' };
  $('#view').innerHTML = views[ui.tab]();
  $('#title').textContent = titles[ui.tab];
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#fab').style.display = ui.tab === 'reglages' ? 'none' : '';
}

// ---------- Formulaires ----------
const dlg = $('#dlg'), form = $('#dlgForm');

function openItem(id) {
  const ex = id && data.items.find((x) => x.id === id);
  const it = ex ? { ...ex } : { id: uid(), type: 'devoir', title: '', courseId: ui.courseId || '', due: ymd(today()), time: '', weight: '', notes: '', done: false, recur: 'none' };
  if (!ex && ui.tab === 'semaine' && ui.weekOffset) it.due = ymd(addDays(monday(today()), ui.weekOffset * 7));
  const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
  const courses = { '': 'Aucun (perso)', ...Object.fromEntries(data.courses.filter((c) => !c.deleted).map((c) => [c.id, c.code + ' · ' + c.name])) };
  form.innerHTML = `<h3>${ex ? 'Modifier' : 'Ajouter'}</h3>
    <label>Titre</label><input name="title" required value="${esc(it.title)}" placeholder="TP2, Examen intra…">
    <div class="row"><div><label>Type</label><select name="type">${opts(Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, v.icon + ' ' + v.label])), it.type)}</select></div>
    <div><label>Cours</label><select name="courseId">${opts(courses, it.courseId || '')}</select></div></div>
    <div class="row"><div><label>Date</label><input name="due" type="date" value="${esc(it.due)}"></div>
    <div><label>Heure</label><input name="time" type="time" value="${esc(it.time)}"></div></div>
    <div class="row"><div><label>Pondération (%)</label><input name="weight" type="number" min="0" max="100" step="0.5" value="${esc(it.weight)}"></div>
    <div><label>Récurrence</label><select name="recur">${opts(RECUR, it.recur || 'none')}</select></div></div>
    <label>Notes</label><textarea name="notes" rows="3">${esc(it.notes)}</textarea>
    <div class="btns">${ex ? '<button type="button" class="btn bad" data-act="del">Supprimer</button>' : ''}<span class="sp"></span>
    <button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn" value="ok">Enregistrer</button></div>`;
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(form);
    for (const k of ['title', 'type', 'courseId', 'due', 'time', 'notes', 'recur']) it[k] = (f.get(k) || '').trim();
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
  const ex = id && course(id);
  const c = ex ? { ...ex } : { id: uid(), code: '', name: '', prof: '', color: '#7c9cff' };
  form.innerHTML = `<h3>${ex ? 'Modifier le cours' : 'Nouveau cours'}</h3>
    <div class="row"><div><label>Sigle</label><input name="code" required value="${esc(c.code)}" placeholder="GIN-1000"></div>
    <div style="flex:0 0 90px"><label>Couleur</label><input name="color" type="color" value="${esc(c.color)}"></div></div>
    <label>Nom</label><input name="name" required value="${esc(c.name)}">
    <label>Enseignant·e</label><input name="prof" value="${esc(c.prof)}">
    <div class="btns">${ex ? '<button type="button" class="btn bad" data-act="del">Supprimer</button>' : ''}<span class="sp"></span>
    <button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn">Enregistrer</button></div>`;
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(form);
    for (const k of ['code', 'name', 'prof', 'color']) c[k] = (f.get(k) || '').trim();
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
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-toggle],[data-edit],[data-tab],[data-week],[data-filter],[data-course],[data-act]');
  if (!t || dlg.contains(t)) return;
  const d = t.dataset;
  if (d.toggle) { e.stopPropagation(); return toggleDone(d.toggle); }
  if (d.edit) return openItem(d.edit);
  if (d.tab) { ui.tab = d.tab; ui.courseId = null; return render(); }
  if (d.week !== undefined) { e.preventDefault(); ui.weekOffset = d.week === '0' ? 0 : ui.weekOffset + Number(d.week); return render(); }
  if (d.filter) { ui.filter = d.filter; return render(); }
  if (d.course) { ui.tab = 'cours'; ui.courseId = d.course; return render(); }
  switch (d.act) {
    case 'back': ui.courseId = null; return render();
    case 'addCourse': return openCourse();
    case 'editCourse': return openCourse(d.id);
    case 'saveCfg':
      cfg = { owner: $('#cOwner').value.trim(), repo: $('#cRepo').value.trim(), token: $('#cToken').value.trim() };
      saveCfg(); return sync(true);
    case 'saveSession':
      data.settings = { sessionStart: $('#sStart').value, sessionWeeks: Number($('#sWeeks').value) || 15, updatedAt: now() };
      toast('Session enregistrée'); return touch();
    case 'export': return exportJson();
  }
});
document.addEventListener('change', (e) => { if (e.target.id === 'imp') importJson(e.target.files[0]); });
$('#fab').onclick = () => openItem();
$('#syncBtn').onclick = () => sync(true);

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
    if (!dlg.open && ui.tab !== 'reglages') render();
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
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
sync(false);
