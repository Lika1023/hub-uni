/* Hub Uni : tableau de bord, tâches perso, notes et cote, Pomodoro, recherche, notifications.
   Chargé avant app.js ; utilise ses fonctions globales au moment de l'appel. */
'use strict';

const DOW_UP = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];
const DOW_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const dowOf = (d) => (d.getDay() + 6) % 7;
const mascot = () => (data.settings.mascotImg && /^data:image\//.test(data.settings.mascotImg) ? `<img class="mimg" src="${data.settings.mascotImg}" alt="">` : esc(data.settings.mascot || '🐳'));

// Image de mascotte : recadrée en carré 256 px (JPEG), gardée dans les données privées synchronisées
function readMascot(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Choisis une image');
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const k = Math.min(img.width, img.height), x = (img.width - k) / 2, y = (img.height - k) / 2;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.drawImage(img, x, y, k, k, 0, 0, S, S);
    URL.revokeObjectURL(url);
    data.settings = { ...data.settings, mascotImg: c.toDataURL('image/jpeg', 0.85), updatedAt: now() };
    toast('Mascotte mise à jour'); touch();
  };
  img.onerror = () => toast('Image illisible');
  img.src = url;
}
const shortProf = (p) => { if (!p) return ''; const w = p.trim().split(/\s+/); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : p; };
const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${pad(min % 60)}` : `${min} min`);

// Libellé rappel / récurrence d'une tâche
function persoLabel(i) {
  if (i.remind) { const d = new Date(i.remind); return `⏰ rappel ${DOW_SHORT[dowOf(d)]} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  if (i.recur && i.recur !== 'none') {
    if (i.recur === 'weekly' && i.due) return `🔁 chaque ${DOW_SHORT[dowOf(parse(i.due))]}`;
    return '🔁 ' + RECUR[i.recur].toLowerCase();
  }
  return i.due ? rel(i).txt : '';
}

// ---------- Tableau de bord ----------
function viewAccueil() {
  const t = today(), s = monday(t), e = addDays(s, 6), w = sessionWeek(t);
  const ev = live().filter((i) => i.type !== 'perso');
  const week = ev.filter((i) => i.due && parse(i.due) >= s && parse(i.due) <= e);
  const sub = [fmtLong(t), w ? `semaine ${w} sur ${data.settings.sessionWeeks}` : '', `${week.length} livrable${week.length > 1 ? 's' : ''} cette semaine`].filter(Boolean).join(' · ');
  let h = `<div class="hello dash"><div class="mmasc">${mascot()}</div><div><h1>Bonjour ${esc(data.settings.name || '')} ☁️</h1><p>${esc(sub)}</p></div></div>`;
  h += '<div class="quick"><button data-tab="perso">✅ Tâches perso</button><button data-tab="notes">📊 Notes et cote</button><button data-tab="calendrier">🗓️ Calendrier</button></div>';
  h += statsRow();
  const left = `<div class="dgrid"><div>${weekBox()}</div><div class="stack">${loadBox()}${cheerBox()}<div class="pomo-slot mob"></div></div></div>
    <h2 style="margin-top:26px">Mes cours <small>${esc(ui.session === 'all' ? 'toutes les sessions' : sessLabel(ui.session))}</small></h2>${courseGrid()}`;
  const right = `${persoBox()}${miniCal()}${datesBox()}`;
  h += `<div class="dash3"><div>${left}</div><div class="stack">${right}</div></div>`;
  return h;
}

function statsRow() {
  const t = today(), s = monday(t), e = addDays(s, 6);
  const ev = live().filter((i) => i.type !== 'perso');
  const week = ev.filter((i) => !i.done && i.due && parse(i.due) >= s && parse(i.due) <= e);
  const late = ev.filter((i) => !i.done && i.due && parse(i.due) < t).sort(byDue);
  const done = ev.filter((i) => i.done);
  const doneWeek = done.filter((i) => (i.doneAt || 0) >= s.getTime()).length;
  const nextEx = ev.filter((i) => !i.done && i.type === 'examen' && i.due && parse(i.due) >= t).sort(byDue)[0];
  const byType = Object.keys(TYPES).map((k) => { const n = week.filter((i) => i.type === k).length; return n ? `${n} ${TYPES[k].label.toLowerCase()}${n > 1 ? 's' : ''}` : ''; }).filter(Boolean).join(', ');
  const card = (tone, icon, val, label, sub, act) => `<div class="kpi ${tone}" ${act}><div class="kic">${icon}</div><b>${val}</b><small>${label}</small><em>${sub}</em></div>`;
  const exDays = nextEx ? diffDays(parse(nextEx.due), t) : null;
  return `<div class="kpis">
    ${card('blue', '📌', week.length, 'À faire cette semaine', byType || 'semaine tranquille', 'data-dash="semaine"')}
    ${card('pink', '⚠️', late.length, 'En retard', late.length ? esc(late[0].title) : 'rien en retard 🎉', 'data-tab="restants"')}
    ${card('green', '🏆', done.length, 'Terminés', `+${doneWeek} depuis lundi`, 'data-tab="restants"')}
    ${card('violet', ic('examen'), nextEx ? (exDays === 0 ? "auj." : exDays + ' j') : '·', 'Prochain examen', nextEx ? esc(((course(nextEx.courseId) || {}).code || '') + ' · ' + nextEx.title) : 'aucun à venir', 'data-dash="examens"')}
  </div>`;
}

function dashRow(i) {
  const c = course(i.courseId), d = i.due ? parse(i.due) : null;
  const meta = [c && c.code, TYPES[i.type]?.label, i.time && i.time.replace(':', ' h '), i.weight && i.weight + ' %'].filter(Boolean).map(esc).join(' · ');
  const r = rel(i);
  return `<div class="drow ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}">
    <div class="dd">${d ? `<small>${DOW_UP[dowOf(d)]}</small><b>${d.getDate()}</b>` : '<small>·</small>'}</div>
    <div class="body"><div class="t">${ic(i.type)} ${esc(i.title)}</div><div class="meta">${meta}${r.cls === 'late' ? ` · <span class="lt">${esc(r.txt)}</span>` : ''}</div></div>
    <button class="chk" data-toggle="${i.id}" aria-label="Terminé">${i.done ? '✓' : ''}</button></div>`;
}

function weekBox() {
  const t = today(), s = monday(t), e = addDays(s, 6), mode = ui.dash || 'semaine';
  const ev = live().filter((i) => i.type !== 'perso');
  let l;
  if (mode === 'semaine') l = ev.filter((i) => i.due && parse(i.due) >= s && parse(i.due) <= e).sort((a, b) => byDue(a, b));
  else if (mode === 'restants') l = ev.filter((i) => !i.done).sort(byDue).slice(0, 8);
  else l = ev.filter((i) => !i.done && i.type === 'examen').sort(byDue);
  const empty = { semaine: 'Rien à remettre cette semaine 🌿', restants: 'Tout est fait 🎉', examens: 'Aucun examen à venir' }[mode];
  return `<div class="box"><div class="boxh"><h2>Semaine en cours</h2>
    <div class="seg sm">${[['semaine', 'Semaine'], ['restants', 'Restants'], ['examens', 'Examens']].map(([k, n]) => `<button data-dash="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="dlist">${l.length ? l.map(dashRow).join('') : `<div class="empty">${empty}</div>`}</div>
    ${mode !== 'semaine' || l.length > 6 ? '<a href="#" class="more" data-tab="restants">Tout voir ›</a>' : ''}</div>`;
}

// Charge des 8 prochaines semaines + alerte chevauchements
function loadBox() {
  const s0 = monday(today()), ev = live().filter((i) => i.type !== 'perso' && !i.done && i.due);
  const weeks = [];
  for (let k = 0; k < 8; k++) {
    const s = addDays(s0, 7 * k), e = addDays(s, 6);
    const l = ev.filter((i) => parse(i.due) >= s && parse(i.due) <= e);
    weeks.push({ s, l, w: l.reduce((a, i) => a + (Number(i.weight) || 0), 0) });
  }
  const max = Math.max(1, ...weeks.map((x) => x.l.length));
  const heavy = weeks.reduce((a, x) => (x.l.length > a.l.length ? x : a), weeks[0]);
  const days = {};
  ev.filter((i) => i.type === 'examen' || i.type === 'remise').forEach((i) => (days[i.due] = (days[i.due] || 0) + 1));
  const clash = Object.entries(days).filter(([d, n]) => n > 1 && parse(d) >= s0).sort()[0];
  const lab = (x) => { const n = sessionWeek(x.s); return n ? 'S' + n : fmt(x.s).replace('.', ''); };
  let alert = '';
  if (heavy.l.length >= 3) alert = `⚠️ ${sessionWeek(heavy.s) ? 'Semaine ' + sessionWeek(heavy.s) : 'Semaine du ' + fmt(heavy.s)} chargée : ${heavy.l.length} livrables${heavy.w ? ` (${heavy.w} %)` : ''}`;
  if (clash) alert += `${alert ? '<br>' : ''}⚠️ ${clash[1]} remises ou examens le ${fmt(parse(clash[0]))}`;
  return `<div class="box load"><h2 style="margin:0 0 12px">Charge des semaines</h2>
    <div class="lbars">${weeks.map((x, k) => `<div data-week="${ymd(x.s)}" title="${x.l.length} livrable(s)"><i class="${k === 0 ? 'now' : x.l.length >= 3 ? 'hot' : ''}" style="height:${Math.max(10, (x.l.length / max) * 100)}%"></i><span>${lab(x)}</span></div>`).join('')}</div>
    <p class="lalert">${alert || '✨ Aucune semaine surchargée'}</p></div>`;
}

function cheerBox() {
  const t = today(), s = monday(t), ev = live().filter((i) => i.type !== 'perso');
  const late = ev.filter((i) => !i.done && i.due && parse(i.due) < t).length;
  const doneW = ev.filter((i) => i.done && (i.doneAt || 0) >= s.getTime()).length;
  const next = ev.filter((i) => !i.done && i.due && parse(i.due) >= t).sort(byDue)[0];
  const n = data.settings.name || '';
  const title = late ? `Courage, ${n} !` : doneW ? `Tu gères, ${n} !` : `On s'y met, ${n} ?`;
  const txt = [doneW ? `${doneW} livrable${doneW > 1 ? 's' : ''} fait${doneW > 1 ? 's' : ''} cette semaine.` : '', late ? `${late} en retard à rattraper.` : '', next ? `Prochain : ${next.title} ${rel(next).txt}.` : 'Rien à l’horizon.'].filter(Boolean).join(' ');
  return `<div class="cheer"><div><b>${esc(title)}</b><p>${esc(txt)}</p></div><span>${mascot()}</span></div>`;
}

function courseGrid() {
  const t = today(), cs = activeCourses();
  if (!cs.length) return '<div class="panel"><p>Aucun cours dans cette session.</p></div>';
  return `<div class="cgrid">${cs.map((c) => {
    const all = live().filter((i) => i.courseId === c.id), done = all.filter((i) => i.done).length;
    const ex = all.filter((i) => !i.done && i.type === 'examen' && i.due && parse(i.due) >= t).sort(byDue)[0];
    const nx = all.filter((i) => !i.done && i.due && parse(i.due) >= t).sort(byDue)[0];
    const extra = ex ? `examen dans ${diffDays(parse(ex.due), t)} j` : nx ? `${nx.title.slice(0, 18)} ${rel(nx).txt}` : '';
    return `<div class="mc" style="--c:${c.color}" data-course="${c.id}"><div class="mch"><i></i>${esc(c.code)}</div>
      <div class="mcn">${esc(c.name)}</div><small>${esc(shortProf(c.prof))}</small>
      <div class="mbar"><i style="width:${progress(c.id)}%"></i></div>
      <div class="mcf">${done}/${all.length} livrables${extra ? ' · ' + esc(extra) : ''}</div></div>`;
  }).join('')}</div>`;
}

function persoBox() {
  const l = live().filter((i) => i.type === 'perso' && (!i.done || i.due === ymd(today()))).sort((a, b) => a.done - b.done || byDue(a, b)).slice(0, 6);
  return `<div class="box pbox"><div class="boxh"><h2>Tâches perso</h2><button class="plus" data-act="addPerso" aria-label="Ajouter une tâche">+</button></div>
    ${l.length ? l.map((i) => `<div class="pt ${i.done ? 'done' : ''}" data-edit="${i.id}"><button class="pchk" data-toggle="${i.id}" aria-label="Fait">${i.done ? '✓' : ''}</button>
      <div><b>${esc(i.title)}</b><small>${esc(persoLabel(i))}</small></div></div>`).join('') : '<div class="empty">Aucune tâche perso.</div>'}
    <a href="#" class="more" data-tab="perso">Toutes mes tâches ›</a></div>`;
}

function miniCal() {
  const base = ui.mini ? parse(ui.mini) : today();
  const first = new Date(base.getFullYear(), base.getMonth(), 1), tS = ymd(today());
  let cur = monday(first), cells = '';
  for (let k = 0; k < 42; k++) {
    if (k === 35 && cur.getMonth() !== base.getMonth()) break;
    const s = ymd(cur), n = onDay(s).filter((i) => !i.done).length, cal = calEntries(s).length;
    const cls = [cur.getMonth() !== base.getMonth() && 'out', s === tS && 'today', dowOf(cur) > 4 && 'we', isOff(s) && 'off'].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-mday="${s}">${cur.getDate()}${n || cal ? `<i style="--c:${n ? colorOf(onDay(s).find((i) => !i.done)) : 'var(--acc)'}"></i>` : ''}</button>`;
    cur = addDays(cur, 1);
  }
  const next = (data.settings.calendar || []).filter((e) => (e.end || e.start) >= tS)[0];
  return `<div class="box mini"><div class="boxh"><h2 style="text-transform:capitalize">${MONTHS_L[base.getMonth()]} ${base.getFullYear()}</h2>
    <div class="mnav"><button data-mini="-1" aria-label="Mois précédent">‹</button><button data-mini="1" aria-label="Mois suivant">›</button></div></div>
    <div class="seg xs">${[['mois', 'M'], ['semaine', 'S'], ['jour', 'J']].map(([k, n]) => `<button data-calgo="${k}" title="Vue ${k}">${n}</button>`).join('')}</div>
    <div class="mgrid">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}${cells}</div>
    ${next ? `<p class="mnext">${calIcon(next)} ${esc(fmt(parse(next.start)))} · ${esc(next.label)}</p>` : ''}</div>`;
}

// ---------- Tâches perso ----------
function viewPerso() {
  const t = today(), tS = ymd(t), end = addDays(monday(t), 6);
  const all = live().filter((i) => i.type === 'perso');
  const open = all.filter((i) => !i.done);
  const groups = [
    ['⏰ En retard', open.filter((i) => i.due && i.due < tS)],
    ["☀️ Aujourd'hui", open.filter((i) => i.due === tS)],
    ['📅 Cette semaine', open.filter((i) => i.due && i.due > tS && parse(i.due) <= end)],
    ['🔭 Plus tard', open.filter((i) => i.due && parse(i.due) > end)],
    ['🗂️ Sans date', open.filter((i) => !i.due)],
  ];
  if (ui.showDone) groups.push(['✓ Terminées', all.filter((i) => i.done).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 30)]);
  let h = hello('Tâches perso', `${open.length} à faire · rappels et récurrence`);
  h += `<div class="filters"><button class="on" data-act="addPerso">+ Nouvelle tâche</button><button data-act="notifOn">🔔 Activer les rappels</button>
    <button data-act="toggleDone" class="${ui.showDone ? 'on' : ''}" style="margin-left:auto">${ui.showDone ? '✓ ' : ''}terminées</button></div>`;
  for (const [g, l] of groups) if (l.length) h += `<h2>${g} <small>${l.length}</small></h2><div class="list">${l.sort(byDue).map((i) => itemRow(i)).join('')}</div>`;
  if (!open.length && !ui.showDone) h += '<div class="panel"><p>Aucune tâche. Ajoute tes courses, paiements, rendez-vous… avec un rappel ou une récurrence.</p></div>';
  return h;
}

// ---------- Notes et cote ----------
const DEFAULT_SCALE = [['A+', 90, 4.33], ['A', 85, 4], ['A-', 80, 3.67], ['B+', 77, 3.33], ['B', 73, 3], ['B-', 70, 2.67], ['C+', 65, 2.33], ['C', 60, 2], ['C-', 57, 1.67], ['D+', 54, 1.33], ['D', 50, 1], ['E', 0, 0]];
const scale = () => data.settings.scale || DEFAULT_SCALE;
const coteOf = (p) => scale().find((x) => p >= x[1]) || scale()[scale().length - 1];

function courseGrades(cid) {
  const l = live().filter((i) => i.courseId === cid && i.type !== 'perso' && Number(i.weight) > 0).sort(byDue);
  const base = l.reduce((a, i) => a + Number(i.weight), 0);
  const g = l.filter((i) => i.grade !== undefined && i.grade !== null && i.grade !== '');
  const wDone = g.reduce((a, i) => a + Number(i.weight), 0);
  const pts = g.reduce((a, i) => a + (Number(i.grade) * Number(i.weight)) / 100, 0);
  const avg = wDone ? (pts / wDone) * 100 : null;
  return { l, base, wDone, pts, avg };
}

function viewNotes() {
  const cs = activeCourses();
  const rows = cs.map((c) => ({ c, g: courseGrades(c.id) }));
  const withAvg = rows.filter((r) => r.g.avg !== null);
  const cr = (c) => Number(c.credits) || 3;
  const tot = withAvg.reduce((a, r) => a + cr(r.c), 0);
  const mean = tot ? withAvg.reduce((a, r) => a + r.g.avg * cr(r.c), 0) / tot : null;
  const gpa = tot ? withAvg.reduce((a, r) => a + coteOf(r.g.avg)[2] * cr(r.c), 0) / tot : null;
  let h = hello('Notes et cote', mean === null ? 'Entre tes notes pour voir ta moyenne et ta cote projetée' : `Moyenne projetée ${mean.toFixed(1)} % · cote ${gpa.toFixed(2)} / 4,33`);
  h += `<div class="kpis three"><div class="kpi blue"><div class="kic">📊</div><b>${mean === null ? '·' : mean.toFixed(1) + ' %'}</b><small>Moyenne projetée</small><em>pondérée par crédits</em></div>
    <div class="kpi violet"><div class="kic">🎓</div><b>${gpa === null ? '·' : gpa.toFixed(2)}</b><small>Cote de session</small><em>sur 4,33</em></div>
    <div class="kpi green"><div class="kic">✏️</div><b>${rows.reduce((a, r) => a + r.g.l.filter((i) => i.grade !== undefined && i.grade !== '' && i.grade !== null).length, 0)}</b><small>Notes entrées</small><em>sur ${rows.reduce((a, r) => a + r.g.l.length, 0)} évaluations</em></div></div>`;
  h += '<div class="ngrid">';
  for (const { c, g } of rows) {
    const cote = g.avg !== null ? coteOf(g.avg) : null;
    const tgt = scale().find((x) => x[0] === (c.target || 'A')) || scale()[1];
    const restW = Math.max(0, g.base - g.wDone);
    const need = restW ? ((tgt[1] * g.base) / 100 - g.pts) / restW * 100 : null;
    const needTxt = !g.base ? '' : restW === 0 ? (g.avg >= tgt[1] ? `✓ objectif ${tgt[0]} atteint` : `objectif ${tgt[0]} manqué`) : need <= 0 ? `✓ objectif ${tgt[0]} déjà assuré` : need > 100 ? `objectif ${tgt[0]} hors d'atteinte (${need.toFixed(0)} % requis)` : `il te faut ${need.toFixed(0)} % sur les ${restW} % restants pour ${tgt[0]}`;
    h += `<section class="ncard" style="--c:${c.color}"><header><div><b>${esc(c.code)}</b><small>${esc(c.name)}</small></div>
      <div class="ring" style="--p:${g.avg === null ? 0 : Math.round(g.avg)};--c:${c.color}"><span>${g.avg === null ? '·' : cote[0]}</span></div></header>
      <p class="nsum">${g.avg === null ? 'Aucune note encore.' : `<b>${g.avg.toFixed(1)} %</b> sur ${g.wDone} % évalué · projection ${cote[0]}`}</p>
      <div class="ntgt"><label>Objectif<select data-target="${c.id}">${scale().slice(0, -1).map((x) => `<option ${x[0] === tgt[0] ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></label>
      <label>Crédits<input type="number" min="0" max="12" data-credits="${c.id}" value="${cr(c)}"></label></div>
      ${needTxt ? `<p class="nneed">🎯 ${esc(needTxt)}</p>` : ''}
      <div class="nlist">${g.l.length ? g.l.map((i) => `<div class="nrow"><span class="nt" data-edit="${i.id}">${ic(i.type)} ${esc(i.title)}</span><span class="nw">${esc(i.weight)} %</span>
        <input type="number" min="0" max="100" step="0.1" inputmode="decimal" placeholder="note" data-grade="${i.id}" value="${esc(i.grade ?? '')}"></div>`).join('') : '<div class="empty">Aucune évaluation pondérée. Ajoute la pondération dans les livrables.</div>'}</div></section>`;
  }
  h += '</div>';
  h += `<div class="panel" style="margin-top:18px"><h3>📏 Barème</h3><p>Seuils en %. Vérifie le barème de chaque plan de cours.</p>
    <div class="scale">${scale().map((x, k) => `<label>${esc(x[0])}<input type="number" min="0" max="100" data-scale="${k}" value="${x[1]}"></label>`).join('')}</div>
    <div class="btns"><button class="btn ghost" data-act="resetScale">Par défaut</button><button class="btn" data-act="saveScale">Enregistrer</button></div></div>`;
  return h;
}

// ---------- Pomodoro ----------
const POMO = { focus: 25, pause: 5 };
let pomo = { mode: 'focus', left: POMO.focus * 60, running: false, endAt: 0, courseId: '' };
try { Object.assign(pomo, JSON.parse(localStorage.getItem('hubuni.pomo')) || {}); } catch { /* état neuf */ }
const savePomo = () => localStorage.setItem('hubuni.pomo', JSON.stringify(pomo));
function studyWeek(cid) {
  const s = ymd(monday(today()));
  return (data.study || []).filter((x) => !x.deleted && x.date >= s && (!cid || x.courseId === cid)).reduce((a, x) => a + x.min, 0);
}
function logStudy(min) {
  if (min < 1) return;
  data.study = data.study || [];
  data.study.push({ id: uid(), courseId: pomo.courseId || null, date: ymd(today()), min, updatedAt: now() });
  saveLocal(); scheduleSync();
}
function pomoLeft() { return pomo.running ? Math.max(0, Math.round((pomo.endAt - Date.now()) / 1000)) : pomo.left; }
function pomoHtml() {
  const l = pomoLeft(), c = course(pomo.courseId), wk = studyWeek(pomo.courseId);
  return `<div class="pomo ${pomo.mode}"><div class="ptom">${pomo.mode === 'focus' ? '🍅' : '☕'}</div>
    <b class="ptime">${pomo.mode === 'focus' ? 'Focus' : 'Pause'} ${pad(Math.floor(l / 60))}:${pad(l % 60)}</b>
    <select data-pomocourse aria-label="Cours"><option value="">Tous les cours</option>${activeCourses().map((x) => `<option value="${x.id}" ${x.id === pomo.courseId ? 'selected' : ''}>${esc(x.code)}</option>`).join('')}</select>
    <small>${esc(c ? c.code : 'Total')} · ${hm(wk)} cette sem.</small>
    <div class="pbtns"><button class="btn" data-act="pomoGo">${pomo.running ? 'Pause' : 'Démarrer'}</button><button class="btn ghost" data-act="pomoReset" aria-label="Réinitialiser">↺</button></div></div>`;
}
function renderPomo() { document.querySelectorAll('#pomoSide,.pomo-slot').forEach((el) => (el.innerHTML = pomoHtml())); }
function pomoAct(a) {
  if (a === 'pomoGo') {
    if (pomo.running) { pomo.left = pomoLeft(); pomo.running = false; }
    else { pomo.running = true; pomo.endAt = Date.now() + pomo.left * 1000; }
  } else if (a === 'pomoReset') {
    if (pomo.mode === 'focus') logStudy(Math.floor((POMO.focus * 60 - pomoLeft()) / 60));
    pomo.mode = 'focus'; pomo.running = false; pomo.left = POMO.focus * 60;
  }
  savePomo(); renderPomo();
}
setInterval(() => {
  if (!pomo.running) return;
  const l = pomoLeft();
  document.querySelectorAll('.ptime').forEach((el) => (el.textContent = `${pomo.mode === 'focus' ? 'Focus' : 'Pause'} ${pad(Math.floor(l / 60))}:${pad(l % 60)}`));
  if (l > 0) return;
  if (pomo.mode === 'focus') { logStudy(POMO.focus); notify('🍅 Focus terminé', 'Prends 5 minutes de pause.'); pomo.mode = 'pause'; }
  else { notify('☕ Pause terminée', 'On repart pour 25 minutes ?'); pomo.mode = 'focus'; }
  pomo.running = false; pomo.left = POMO[pomo.mode] * 60; savePomo(); renderPomo();
}, 1000);

// ---------- Notifications ----------
function alerts() {
  const t = today(), tS = ymd(t), nowMs = Date.now(), out = [];
  for (const i of live()) {
    if (i.done) continue;
    if (i.remind && new Date(i.remind).getTime() <= nowMs) out.push({ i, k: '⏰', txt: 'Rappel' });
    else if (i.due && i.due < tS) out.push({ i, k: '⚠️', txt: 'En retard' });
    else if (i.due && diffDays(parse(i.due), t) <= 1) out.push({ i, k: '🔥', txt: i.due === tS ? "Aujourd'hui" : 'Demain' });
    else if (i.type === 'examen' && i.due && diffDays(parse(i.due), t) <= 7) out.push({ i, k: '🎯', txt: `Examen dans ${diffDays(parse(i.due), t)} j` });
  }
  return out;
}
function notify(title, body) {
  toast(title);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  navigator.serviceWorker?.getRegistration().then((r) => (r ? r.showNotification(title, { body, icon: 'icons/icon-192.png' }) : new Notification(title, { body }))).catch(() => {});
}
function checkReminders() {
  const seen = load('hubuni.notified') || {}, nowMs = Date.now();
  let changed = false;
  for (const i of data.items) {
    if (i.deleted || i.done || !i.remind || seen[i.id] === i.remind) continue;
    if (new Date(i.remind).getTime() <= nowMs) { notify('⏰ ' + i.title, persoLabel(i)); seen[i.id] = i.remind; changed = true; }
  }
  if (changed) localStorage.setItem('hubuni.notified', JSON.stringify(seen));
  const nb = document.getElementById('nb'); if (nb) { const n = alerts().length; nb.textContent = n || ''; nb.hidden = !n; }
}
setInterval(checkReminders, 30000);

function openNotifs() {
  const dlg = $('#dlg'), form = $('#dlgForm'), l = alerts();
  form.innerHTML = `<h3>🔔 Notifications</h3>
    ${l.length ? `<div class="list">${l.map(({ i, k, txt }) => `<div class="item" style="--c:${colorOf(i)}" data-go="${i.id}"><div class="body"><div class="t">${k} ${esc(i.title)}</div><div class="meta">${esc(txt)}${course(i.courseId) ? ' · ' + esc(course(i.courseId).code) : ''}</div></div></div>`).join('')}</div>` : '<p class="empty">Rien d’urgent 🎉</p>'}
    <div class="btns">${'Notification' in window && Notification.permission !== 'granted' ? '<button type="button" class="btn ghost" data-act="notifOn">Activer les rappels sur cet appareil</button>' : ''}<span class="sp"></span><button type="button" class="btn" data-act="cancel">Fermer</button></div>`;
  form.onsubmit = (e) => e.preventDefault();
  form.onclick = (e) => {
    const g = e.target.closest('[data-go]'), a = e.target.dataset.act;
    if (a === 'cancel') dlg.close();
    if (a === 'notifOn') askNotif();
    if (g) { dlg.close(); openItem(g.dataset.go); }
  };
  dlg.showModal();
}
function askNotif() {
  if (!('Notification' in window)) return toast("Sur iPhone : ajoute l'app à l'écran d'accueil d'abord");
  Notification.requestPermission().then((p) => toast(p === 'granted' ? 'Rappels activés ✓' : 'Rappels refusés'));
}

// ---------- Recherche globale ----------
function openSearch() {
  const dlg = $('#dlg'), form = $('#dlgForm');
  form.innerHTML = `<h3>🔍 Rechercher</h3><input id="q" placeholder="Devoir, cours, prof, date…" autocomplete="off"><div id="qr" class="qr"></div>
    <div class="btns"><span class="sp"></span><button type="button" class="btn ghost" data-act="cancel">Fermer</button></div>`;
  const run = () => {
    const q = $('#q').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const m = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q);
    if (!q) return ($('#qr').innerHTML = '');
    const cs = allCourses().filter((c) => m(c.code) || m(c.name) || m(c.prof)).slice(0, 5);
    const its = data.items.filter((i) => !i.deleted && (m(i.title) || m(i.notes) || m((course(i.courseId) || {}).code))).sort(byDue).slice(0, 25);
    const cal = (data.settings.calendar || []).filter((e) => m(e.label)).slice(0, 5);
    $('#qr').innerHTML = [
      ...cs.map((c) => `<div class="item" style="--c:${c.color}" data-gocourse="${c.id}"><div class="body"><div class="t">📚 ${esc(c.code)} · ${esc(c.name)}</div><div class="meta">${esc(c.prof || '')} · ${esc(sessLabel(c.session))}</div></div></div>`),
      ...its.map((i) => `<div class="item ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-go="${i.id}"><div class="body"><div class="t">${ic(i.type)} ${esc(i.title)}</div><div class="meta">${esc([(course(i.courseId) || {}).code, i.due && fmt(parse(i.due)), i.done && 'terminé'].filter(Boolean).join(' · '))}</div></div></div>`),
      ...cal.map((e) => `<div class="item" style="--c:#4f7cff" data-goday="${e.start}"><div class="body"><div class="t">${calIcon(e)} ${esc(e.label)}</div><div class="meta">${esc(fmt(parse(e.start)))}</div></div></div>`),
    ].join('') || '<p class="empty">Aucun résultat</p>';
  };
  form.oninput = run;
  form.onsubmit = (e) => e.preventDefault();
  form.onclick = (e) => {
    const a = e.target.dataset.act, g = e.target.closest('[data-go],[data-gocourse],[data-goday]');
    if (a === 'cancel') return dlg.close();
    if (!g) return;
    dlg.close();
    if (g.dataset.go) openItem(g.dataset.go);
    else if (g.dataset.gocourse) { const c = course(g.dataset.gocourse); if (c && !inSess(c)) ui.session = 'all'; ui.tab = 'cours'; ui.courseId = g.dataset.gocourse; render(); }
    else { ui.tab = 'calendrier'; ui.cal = 'jour'; ui.sel = g.dataset.goday; render(); }
  };
  dlg.showModal(); $('#q').focus();
}

// Actions propres à ces vues (appelé par le gestionnaire de clics d'app.js)
function extraClick(t, d) {
  if (d.dash) { ui.dash = d.dash; if (ui.tab !== 'accueil') ui.tab = 'accueil'; render(); return true; }
  if (d.mini) { const b = ui.mini ? parse(ui.mini) : today(); ui.mini = ymd(new Date(b.getFullYear(), b.getMonth() + Number(d.mini), 1)); render(); return true; }
  if (d.mday) { ui.tab = 'calendrier'; ui.cal = 'jour'; ui.sel = d.mday; window.scrollTo(0, 0); render(); return true; }
  if (d.calgo) { ui.tab = 'calendrier'; ui.cal = d.calgo; window.scrollTo(0, 0); render(); return true; }
  if (d.week) { ui.tab = 'calendrier'; ui.cal = 'semaine'; ui.sel = d.week; window.scrollTo(0, 0); render(); return true; }
  switch (d.act) {
    case 'search': openSearch(); return true;
    case 'notifs': openNotifs(); return true;
    case 'notifOn': askNotif(); return true;
    case 'add': openItem(); return true;
    case 'delMascot': { const s = { ...data.settings, updatedAt: now() }; delete s.mascotImg; data.settings = s; touch(); return true; }
    case 'pomoGo': case 'pomoReset': pomoAct(d.act); return true;
    case 'saveScale': {
      const sc = scale().map((x, k) => [x[0], Number(document.querySelector(`[data-scale="${k}"]`).value) || 0, x[2]]);
      data.settings = { ...data.settings, scale: sc, updatedAt: now() }; toast('Barème enregistré'); touch(); return true;
    }
    case 'resetScale': { const s = { ...data.settings, updatedAt: now() }; delete s.scale; data.settings = s; touch(); return true; }
  }
  return false;
}
function extraChange(el) {
  const d = el.dataset;
  if (d.grade) {
    const it = data.items.find((x) => x.id === d.grade); if (!it) return true;
    it.grade = el.value === '' ? '' : Math.max(0, Math.min(100, Number(el.value))); upsertItem(it); touch(); return true;
  }
  if (d.target || d.credits) {
    const c = data.courses.find((x) => x.id === (d.target || d.credits)); if (!c) return true;
    if (d.target) c.target = el.value; else c.credits = Number(el.value) || 0;
    c.updatedAt = now(); touch(); return true;
  }
  if (el.id === 'mascFile') { readMascot(el.files[0]); return true; }
  if (d.pomocourse !== undefined) { pomo.courseId = el.value; savePomo(); renderPomo(); return true; }
  return false;
}
