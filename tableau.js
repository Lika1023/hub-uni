/* Hub Uni : tableau de bord, tâches perso, notes et cote, Pomodoro, recherche, notifications.
   Chargé avant app.js ; utilise ses fonctions globales au moment de l'appel. */
'use strict';

const DOW_UP = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
const DOW_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const dowOf = (d) => d.getDay(); // 0 = dimanche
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

// ---------- Couleurs des cours dans les menus déroulants ----------
// Pastille émoji la plus proche (iPhone n'affiche pas les couleurs d'options) + couleur réelle sur ordi
function colorDot(hex) {
  const n = parseInt((hex || '#888').slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
  if (dl < 0.12) return l > 0.6 ? '⚪' : '⚫';
  let h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return '🔴';
  if (h < 45) return l < 0.4 ? '🟤' : '🟠';
  if (h < 70) return '🟡';
  if (h < 165) return '🟢';
  if (h < 255) return '🔵';
  if (h < 300) return '🟣';
  return '🩷';
}
function courseOptions(sel, none, it) {
  const lsel = it && !it.courseId ? 'list:' + (it.list || 'perso') : '';
  return (none ? `<optgroup label="Listes">${lists().map((l) => `<option value="list:${l.id}" ${lsel === 'list:' + l.id ? 'selected' : ''} style="color:${l.color};font-weight:700">${esc(l.name)}</option>`).join('')}</optgroup><optgroup label="Cours">` : '') + activeCourses().map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''} style="color:${c.color};font-weight:700">${esc(c.code)}${none ? ' · ' + esc(cname(c)) : ''}</option>`).join('') + (none ? '</optgroup>' : '');
}

// ---------- Tableau de bord ----------
function viewAccueil() {
  const t = today(), s = monday(t), e = addDays(s, 6), w = sessionWeek(t);
  const ev = live().filter((i) => i.type !== 'perso');
  const week = ev.filter((i) => i.due && parse(i.due) >= s && parse(i.due) <= e);
  const sub = [fmtLong(t), w ? `semaine ${w} sur ${data.settings.sessionWeeks}` : '', `${week.length} livrable${week.length > 1 ? 's' : ''} cette semaine`].filter(Boolean).join(' · ');
  let h = `<div class="hello dash"><div class="mmasc">${mascot()}</div><div><h1>Bonjour ${esc(data.settings.name || '')} ${em('hello', '☁️')}</h1><p>${esc(sub)}</p></div></div>`;
  h += '<div class="quick"><button data-tab="perso">✅ Rappels</button><button data-tab="notes">📊 Notes</button><button data-tab="calendrier">🗓️ Calendrier</button><button data-game="">🧩 Défis</button></div>';
  h += statsRow();
  h += `<div class="gmob">${gamesCard()}</div>`;
  const mid = `${loadBox()}${cheerBox()}<div class="pomo-slot mob"></div>
    <h2 class="dh2">Mes cours <small>${esc(ui.session === 'all' ? 'toutes les sessions' : sessLabel(ui.session))}</small></h2>${courseGrid()}`;
  const right = `<div class="gdesk">${gamesCard()}</div>${brioBox()}${persoBox()}${miniCal()}${datesBox()}`;
  h += `<div class="dash3 fit"><div class="dcol dweek">${weekBox()}</div><div class="dcol stack">${mid}</div><div class="dcol stack">${right}</div></div><div class="box newsfull">${newsBox()}</div>`;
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
    ${card('blue', em('kpi.semaine', '📌'), week.length, 'À faire cette semaine', byType || 'semaine tranquille', 'data-dash="semaine"')}
    ${card('pink', em('kpi.retard', '⚠️'), late.length, 'En retard', late.length ? esc(late[0].title) : 'rien en retard 🎉', 'data-tab="restants"')}
    ${card('green', em('kpi.fini', '🏆'), done.length, 'Terminés', `+${doneWeek} depuis dimanche`, 'data-tab="restants"')}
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
  const t = today(), wk = ui.wk || 0, s = addDays(monday(t), 7 * wk), e = addDays(s, 6), mode = ui.dash || 'semaine';
  const ev = live().filter((i) => i.type !== 'perso');
  const sw = sessionWeek(s), f = (d) => `${d.getDate()} ${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getMonth()]}`;
  const title = mode !== 'semaine' ? 'À faire' : wk === 0 ? 'Semaine en cours' : wk === 1 ? 'Semaine prochaine' : wk === -1 ? 'Semaine passée' : sw ? `Semaine ${sw}` : `Sem. du ${f(s)}`;
  const nav = mode === 'semaine' ? `<div class="wknav"><button data-wk="-1" aria-label="Semaine précédente">‹</button><span>${sw ? `S${sw} · ` : ''}${f(s)} au ${f(e)}</span><button data-wk="1" aria-label="Semaine suivante">›</button>${wk ? '<button data-wk="0" class="wk0">Auj.</button>' : ''}</div>` : '';
  let l;
  if (mode === 'semaine') l = ev.filter((i) => i.due && parse(i.due) >= s && parse(i.due) <= e).sort((a, b) => byDue(a, b));
  else if (mode === 'restants') l = ev.filter((i) => !i.done).sort(byDue).slice(0, 8);
  else l = ev.filter((i) => !i.done && i.type === 'examen').sort(byDue);
  const empty = { semaine: wk ? 'Rien à remettre cette semaine-là' : 'Rien à remettre cette semaine 🌿', restants: 'Tout est fait 🎉', examens: 'Aucun examen à venir' }[mode];
  return `<div class="box wkswipe"><div class="boxh"><h2>${title}</h2>
    <div class="seg sm">${[['semaine', 'Semaine'], ['restants', 'Restants'], ['examens', 'Examens']].map(([k, n]) => `<button data-dash="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>${nav}
    <div class="dlist">${l.length ? l.slice(0, 10).map(dashRow).join('') : `<div class="empty">${empty}</div>`}</div>
    ${mode !== 'semaine' || l.length > 10 ? `<a href="#" class="more" data-tab="restants">${l.length > 10 ? `+${l.length - 10} autres · ` : ''}Tout voir ›</a>` : ''}</div>`;
}

// Charge des 8 prochaines semaines + alerte chevauchements
function loadBox() {
  const f = ui.loadF || 'tout', off = ui.loadOff || 0, cur = ui.wk || 0;
  const keep = (i) => f === 'eval' ? isEval(i) : f === 'faire' ? !isEval(i) : true;
  const s0 = monday(today()), ev = live().filter((i) => !i.done && i.due && (f === 'faire' || i.type !== 'perso') && keep(i));
  const weeks = [];
  for (let k = off; k < off + 8; k++) {
    const s = addDays(s0, 7 * k), e = addDays(s, 6);
    const l = ev.filter((i) => parse(i.due) >= s && parse(i.due) <= e);
    weeks.push({ k, s, l, w: l.reduce((a, i) => a + (isEval(i) ? Number(i.weight) || 0 : 0), 0) });
  }
  const max = Math.max(1, ...weeks.map((x) => x.l.length));
  const heavy = weeks.reduce((a, x) => (x.l.length > a.l.length ? x : a), weeks[0]);
  const days = {};
  ev.filter(isEval).forEach((i) => (days[i.due] = (days[i.due] || 0) + 1));
  const clash = Object.entries(days).filter(([d, n]) => n > 1 && parse(d) >= weeks[0].s && parse(d) <= addDays(weeks[7].s, 6)).sort()[0];
  const lab = (x) => { const n = sessionWeek(x.s); return n ? 'S' + n : fmt(x.s).replace('.', ''); };
  const word = f === 'faire' ? 'tâches' : f === 'eval' ? 'remises/examens' : 'éléments';
  let alert = '';
  if (heavy.l.length >= 3) alert = `⚠️ ${sessionWeek(heavy.s) ? 'Semaine ' + sessionWeek(heavy.s) : 'Semaine du ' + fmt(heavy.s)} chargée : ${heavy.l.length} ${word}${heavy.w ? ` (${heavy.w} %)` : ''}`;
  if (clash) alert += `${alert ? '<br>' : ''}⚠️ ${clash[1]} remises ou examens le ${fmt(parse(clash[0]))}`;
  return `<div class="box load"><div class="boxh"><h2 title="Charge des semaines">Charge</h2>
    <div class="seg sm">${[['tout', 'Tout'], ['faire', 'À faire'], ['eval', 'Éval.']].map(([k, n]) => `<button data-loadf="${k}" class="${f === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="lwrap"><button class="lnav" data-loadoff="-8" aria-label="Semaines précédentes">‹</button>
    <div class="lbars">${weeks.map((x) => `<div data-lwk="${x.k}" title="${x.l.length} ${word}"><em>${x.l.length || ''}</em><i class="${x.k === cur ? 'now' : x.l.length >= 3 ? 'hot' : ''}" style="height:${Math.max(8, (x.l.length / max) * 100)}%"></i><span>${lab(x)}</span></div>`).join('')}</div>
    <button class="lnav" data-loadoff="8" aria-label="Semaines suivantes">›</button></div>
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
    const all = live().filter((i) => i.courseId === c.id && isEval(i)), done = all.filter((i) => i.done).length;
    const ex = all.filter((i) => !i.done && i.type === 'examen' && i.due && parse(i.due) >= t).sort(byDue)[0];
    const nx = all.filter((i) => !i.done && i.due && parse(i.due) >= t).sort(byDue)[0];
    const extra = ex ? `examen dans ${diffDays(parse(ex.due), t)} j` : nx ? `${nx.title.slice(0, 18)} ${rel(nx).txt}` : '';
    return `<div class="mc" style="--c:${c.color}" data-course="${c.id}"><div class="mch"><i></i>${esc(c.code)}</div>
      <div class="mcn">${esc(cname(c))}</div><small>${esc(shortProf(c.prof))}</small>
      <div class="mbar"><i style="width:${progress(c.id)}%"></i></div>
      <div class="mcf">${done}/${all.length} livrables${extra ? ' · ' + esc(extra) : ''}</div></div>`;
  }).join('')}</div>`;
}

// Nouveautés Brio : écrites par la veille du script Tampermonkey (data.feed)
const FEED_IC = { doc: '📄', eval: '📝', avis: '📣', forum: '💬' };
function brioBox() {
  const l = (data.feed || []).filter((f) => !f.deleted && (!f.courseId || !course(f.courseId) || inSess(course(f.courseId)))).slice(0, 7);
  if (!l.length) return '';
  const seenAt = Number(localStorage.getItem('hubuni.feedSeen') || 0);
  const nNew = l.filter((f) => (f.updatedAt || 0) > seenAt).length;
  return `<div class="box"><div class="boxh"><h2>Nouveautés Brio${nNew ? ` <span class="pill">${nNew} nouveau${nNew > 1 ? 'x' : ''}</span>` : ''}</h2>${nNew ? '<button class="plus" data-act="feedSeen" aria-label="Marquer comme vu" title="Marquer comme vu">✓</button>' : ''}</div>
    ${l.map((f) => { const c = course(f.courseId); const tag = f.url && /^https:\/\//.test(f.url) ? 'a' : 'div';
      return `<${tag} class="ev" style="--c:${c ? c.color : '#4f7cff'};text-decoration:none;color:inherit${(f.updatedAt || 0) > seenAt ? ';font-weight:700' : ''}"${tag === 'a' ? ` href="${esc(f.url)}" target="_blank" rel="noopener"` : ''}><div class="ic">${FEED_IC[f.kind] || '•'}</div><div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.title || '')}</b>
        <small>${esc([c ? c.code : '', f.sub || '', f.at ? ago(f.at) : ''].filter(Boolean).join(' · '))}</small></div></${tag}>`; }).join('')}</div>`;
}

function persoBox() {
  const l = live().filter((i) => i.type === 'perso' && (!i.done || i.due === ymd(today()))).sort((a, b) => a.done - b.done || byDue(a, b)).slice(0, 6);
  return `<div class="box pbox"><div class="boxh"><h2>Rappels</h2><button class="plus" data-act="addPerso" aria-label="Ajouter une tâche">+</button></div>
    ${l.length ? l.map((i) => `<div class="pt ${i.done ? 'done' : ''}" data-edit="${i.id}"><button class="pchk" data-toggle="${i.id}" aria-label="Fait">${i.done ? '✓' : ''}</button>
      <div><b>${esc(i.title)}</b><small>${esc(persoLabel(i))}</small></div></div>`).join('') : '<div class="empty">Aucun rappel.</div>'}
    <a href="#" class="more" data-tab="perso">Tous mes rappels ›</a></div>`;
}

function miniCal() {
  const base = ui.mini ? parse(ui.mini) : today();
  const first = new Date(base.getFullYear(), base.getMonth(), 1), tS = ymd(today());
  let cur = monday(first), cells = '';
  for (let k = 0; k < 42; k++) {
    if (k === 35 && cur.getMonth() !== base.getMonth()) break;
    const s = ymd(cur), n = onDay(s).filter((i) => !i.done).length, cal = calEntries(s).length;
    const cls = [cur.getMonth() !== base.getMonth() && 'out', s === tS && 'today', cur.getDay() % 6 === 0 && 'we', isOff(s) && 'off'].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-mday="${s}">${cur.getDate()}${n || cal ? `<i style="--c:${n ? colorOf(onDay(s).find((i) => !i.done)) : 'var(--acc)'}"></i>` : ''}</button>`;
    cur = addDays(cur, 1);
  }
  const next = (data.settings.calendar || []).filter((e) => (e.end || e.start) >= tS)[0];
  return `<div class="box mini"><div class="boxh"><h2 style="text-transform:capitalize">${MONTHS_L[base.getMonth()]} ${base.getFullYear()}</h2>
    <div class="mnav"><button data-mini="-1" aria-label="Mois précédent">‹</button><button data-mini="1" aria-label="Mois suivant">›</button></div></div>
    <div class="seg xs">${[['mois', 'M'], ['semaine', 'S'], ['jour', 'J']].map(([k, n]) => `<button data-calgo="${k}" title="Vue ${k}">${n}</button>`).join('')}</div>
    <div class="mgrid">${['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((x) => `<span>${x}</span>`).join('')}${cells}</div>
    ${next ? `<p class="mnext">${calIcon(next)} ${esc(fmt(parse(next.start)))} · ${esc(next.label)}</p>` : ''}</div>`;
}

// ---------- Vue Jour : heure par heure, rappels intégrés (style Calendrier Apple) ----------
const HOUR = 56;
const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
// Fin d'un examen : « de 10 h 30 à 12 h 20 » dans le texte Brio
function endMin(i, start) {
  const m = (i.notes || '').replace(/ /g, ' ').match(/de\s+(\d{1,2})\s*h\s*(\d{2})?\s+à\s+(\d{1,2})\s*h\s*(\d{2})?/i);
  if (m && toMin(`${m[1]}:${m[2] || 0}`) === start) return toMin(`${m[3]}:${m[4] || 0}`);
  return start + (i.type === 'remise' || i.type === 'perso' ? 30 : 60);
}
function dayTimeline(d) {
  const s = ymd(d), all = onDay(s);
  // Rappels perso avec heure de rappel ce jour-là, même si l'échéance est un autre jour
  const remOnly = live().filter((i) => calVis(i) && i.remind && i.remind.slice(0, 10) === s && i.due !== s);
  const timeOf = (i) => (i.remind && i.remind.slice(0, 10) === s ? i.remind.slice(11, 16) : i.time);
  const items = [...all, ...remOnly];
  const timed = items.filter((i) => timeOf(i)).map((i) => { const st = toMin(timeOf(i)); return { i, st, en: Math.max(st + 25, i.type === 'perso' ? st + 30 : endMin(i, st)) }; }).sort((a, b) => a.st - b.st);
  // Colonnes pour les chevauchements
  const lanes = [];
  for (const e of timed) { let k = lanes.findIndex((end) => end <= e.st); if (k < 0) { k = lanes.length; lanes.push(0); } lanes[k] = e.en; e.lane = k; }
  const nl = Math.max(1, lanes.length);
  const allDay = items.filter((i) => !timeOf(i) && i.type !== 'perso');
  const rem = items.filter((i) => !timeOf(i) && i.type === 'perso');
  const cal = calEntries(s);
  let h = '<div class="dayv">';
  h += `<div class="dtop">${miniCal()}${cal.map((e) => `<div class="adb cal">${calIcon(e)} ${esc(e.label)}</div>`).join('')}
    ${allDay.map((i) => `<div class="adb ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}"><button class="chk" data-toggle="${i.id}">${i.done ? '✓' : ''}</button>${ic(i.type)} ${esc(i.title)}${course(i.courseId) ? ` <small>${esc(course(i.courseId).code)}</small>` : ''}</div>`).join('')}
    <div class="remh"><b>🔔 Rappels</b><button class="plus" data-act="addPerso" aria-label="Ajouter un rappel">+</button></div>
    ${rem.length ? rem.map((i) => `<div class="remr ${i.done ? 'done' : ''}" data-edit="${i.id}"><button class="pchk" data-toggle="${i.id}">${i.done ? '✓' : ''}</button><span>${esc(i.title)}</span><small>${esc(persoLabel(i))}</small></div>`).join('') : '<div class="empty" style="padding:4px 2px">Aucun rappel sans heure.</div>'}</div>`;
  h += `<div class="tl" id="tl" style="--H:${HOUR}px">`;
  for (let k = 0; k < 24; k++) h += `<div class="hr" data-slot="${s}T${pad(k)}:00"><span>${pad(k)}:00</span></div>`;
  for (const e of timed) {
    const top = (e.st / 60) * HOUR, ht = Math.max(e.i.type === 'perso' ? 26 : 44, ((e.en - e.st) / 60) * HOUR - 2), i = e.i, isRem = i.type === 'perso';
    h += `<div class="tev ${isRem ? 'rem' : ''} ${i.done ? 'done' : ''}" style="--c:${colorOf(i)};top:${top}px;height:${ht}px;left:calc(58px + (100% - 62px) * ${e.lane / nl});width:calc((100% - 62px) / ${nl} - 4px)" data-edit="${i.id}">
      ${isRem ? `<button class="pchk" data-toggle="${i.id}">${i.done ? '✓' : ''}</button>` : ''}<div><b>${isRem ? '' : ic(i.type) + ' '}${esc(i.title)}</b><small>${esc(timeOf(i))}${!isRem && e.en > e.st + 30 ? ' à ' + pad(Math.floor(e.en / 60)) + ':' + pad(e.en % 60) : ''}${course(i.courseId) ? ' · ' + esc(course(i.courseId).code) : ''}</small></div></div>`;
  }
  if (s === ymd(today())) { const n = new Date(); const y = ((n.getHours() * 60 + n.getMinutes()) / 60) * HOUR; h += `<div class="nowl" style="top:${y}px"></div><div class="nowt" style="top:${y}px">${pad(n.getHours())}:${pad(n.getMinutes())}</div>`; }
  return h + '</div></div>';
}
// Événements d'un jour : avec heure (colonnes si chevauchement), toute la journée, rappels sans heure
function dayEvents(s) {
  const items = [...onDay(s), ...live().filter((i) => calVis(i) && i.remind && i.remind.slice(0, 10) === s && i.due !== s)];
  const timeOf = (i) => (i.remind && i.remind.slice(0, 10) === s ? i.remind.slice(11, 16) : i.time);
  const timed = items.filter((i) => timeOf(i)).map((i) => { const st = toMin(timeOf(i)); return { i, st, t: timeOf(i), en: Math.max(st + 25, i.type === 'perso' ? st + 30 : endMin(i, st)) }; }).sort((a, b) => a.st - b.st);
  const lanes = [];
  for (const e of timed) { let k = lanes.findIndex((end) => end <= e.st); if (k < 0) { k = lanes.length; lanes.push(0); } lanes[k] = e.en; e.lane = k; }
  return { timed, nl: Math.max(1, lanes.length), allDay: items.filter((i) => !timeOf(i) && i.type !== 'perso'), rem: items.filter((i) => !timeOf(i) && i.type === 'perso'), cal: calEntries(s) };
}

// ---------- Vue Semaine : 7 colonnes heure par heure ----------
function weekTimeline(start) {
  const days = [...Array(7)].map((_, k) => addDays(start, k)), tS = ymd(today());
  const ev = days.map((d) => dayEvents(ymd(d)));
  let h = `<div class="wkv"><div class="wscroll"><div class="whead"><div></div>${days.map((d, k) => `<div class="wh ${ymd(d) === tS ? 'today' : ''} ${isOff(ymd(d)) ? 'off' : ''}" data-day="${ymd(d)}"><small>${DOW[k]}.</small><b>${d.getDate()}</b></div>`).join('')}</div>
    <div class="wall"><div class="wlab">journée</div>${ev.map((e) => `<div class="wad">${e.cal.map((c) => `<span class="adb cal" title="${esc(c.label)}">${calIcon(c)} ${esc(c.label)}</span>`).join('')}
      ${e.allDay.map((i) => `<span class="adb ${i.done ? 'done' : ''}" style="--c:${colorOf(i)}" data-edit="${i.id}" title="${esc(i.title)}">${ic(i.type)} ${esc(i.title)}</span>`).join('')}
      ${e.rem.map((i) => `<span class="adb rem ${i.done ? 'done' : ''}" data-edit="${i.id}" title="${esc(i.title)}"><button class="pchk" data-toggle="${i.id}">${i.done ? '✓' : ''}</button>${esc(i.title)}</span>`).join('')}</div>`).join('')}</div>
    <div class="tl wtl" id="tl" style="--H:${HOUR}px">`;
  for (let k = 0; k < 24; k++) h += `<div class="whr"><span>${pad(k)}:00</span>${days.map((d) => `<i data-slot="${ymd(d)}T${pad(k)}:00"></i>`).join('')}</div>`;
  ev.forEach((e, dk) => {
    for (const x of e.timed) {
      const i = x.i, isRem = i.type === 'perso', top = (x.st / 60) * HOUR, ht = Math.max(isRem ? 24 : 40, ((x.en - x.st) / 60) * HOUR - 2);
      h += `<div class="tev ${isRem ? 'rem' : ''} ${i.done ? 'done' : ''}" style="--c:${colorOf(i)};top:${top}px;height:${ht}px;left:calc(50px + (100% - 50px) / 7 * (${dk} + ${x.lane / e.nl}) + 2px);width:calc((100% - 50px) / 7 / ${e.nl} - 4px)" data-edit="${i.id}" title="${esc(i.title)}">
        ${isRem ? `<button class="pchk" data-toggle="${i.id}">${i.done ? '✓' : ''}</button>` : ''}<div><b>${esc(i.title)}</b><small>${esc(x.t)}${course(i.courseId) ? ' · ' + esc(course(i.courseId).code) : ''}</small></div></div>`;
    }
  });
  const tk = days.findIndex((d) => ymd(d) === tS);
  if (tk >= 0) { const n = new Date(); const y = ((n.getHours() * 60 + n.getMinutes()) / 60) * HOUR; h += `<div class="nowl nowall" style="top:${y}px"></div><div class="nowl" style="top:${y}px;left:calc(50px + (100% - 50px) / 7 * ${tk});right:auto;width:calc((100% - 50px) / 7)"></div><div class="nowt" style="top:${y}px">${pad(n.getHours())}:${pad(n.getMinutes())}</div>`; }
  return h + '</div></div></div>';
}

function afterRender() {
  placeNews();
  const tl = document.getElementById('tl');
  if (!tl) return;
  const first = tl.querySelector('.tev'), n = new Date();
  const target = ui.sel && ui.sel !== ymd(today()) ? (first ? first.offsetTop - HOUR : 7 * HOUR) : Math.max(0, (n.getHours() - 1) * HOUR);
  tl.scrollTop = Math.min(target, 7 * HOUR + (first ? first.offsetTop : 0));
}

// Imbrique « Nouvelles et sport » dans la colonne qui laisse le moins de vide
function placeNews() {
  const g = document.querySelector('.dash3.fit'), n = document.querySelector('.newsfull');
  if (!g || !n) return;
  const cols = [...g.querySelectorAll(':scope > .dcol')];
  g.after(n); n.classList.remove('incol'); n.querySelectorAll('.newsi').forEach((x) => (x.hidden = false));
  if (cols.length < 3 || getComputedStyle(g).gridTemplateColumns.split(' ').length < 3) return;
  const hs = cols.map((c) => c.getBoundingClientRect().height), target = Math.max(...hs), k = hs.indexOf(Math.min(...hs));
  if (target - hs[k] < 170) return; // trou trop petit : reste en pleine largeur
  n.classList.add('incol'); cols[k].appendChild(n);
  const items = [...n.querySelectorAll('.newsi')];
  while (items.length > 2 && cols[k].getBoundingClientRect().height > target + 4) items.pop().hidden = true;
}
let newsResize;
window.addEventListener('resize', () => { clearTimeout(newsResize); newsResize = setTimeout(placeNews, 200); });

// ---------- Actualité (Radio-Canada, mise à jour aux 2 h par GitHub Actions → news.json) ----------
let news = { items: [], at: 0 };
async function loadNews(force) {
  if (!force && Date.now() - news.at < 20 * 60 * 1000) return;
  try { const r = await fetch('news.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { news = { ...(await r.json()), at: Date.now() }; if (ui.tab === 'accueil' && !$('#dlg').open) render(); } } catch { /* hors ligne */ }
}
function ago(ts) { const m = Math.round((Date.now() - ts) / 60000); return m < 60 ? `il y a ${Math.max(1, m)} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : fmt(new Date(ts)); }
let sports = null;
async function loadSports() {
  try { const r = await fetch('sports.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { sports = await r.json(); if (ui.tab === 'accueil' && !$('#dlg').open) render(); } } catch { /* hors ligne */ }
}
const DOWL = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
function when(iso) {
  const d = new Date(iso), t = today(), n = diffDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), t);
  const day = n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : n === -1 ? 'hier' : `${DOWL[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${day} ${pad(d.getHours())} h ${pad(d.getMinutes())}`;
}
const inDays = (iso) => { const d = new Date(iso); return diffDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), today()); };
function newsList(l, n = 8) {
  return l && l.length ? `<div class="news">${l.slice(0, n).map((x) => `<a class="newsi" href="${esc(x.link)}" target="_blank" rel="noopener">${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ''}<div><small>${esc(x.cat || x.src || '')}${x.ts ? ' · ' + esc(ago(x.ts)) : ''}</small><b>${esc(x.title)}</b></div></a>`).join('')}</div>` : '<div class="panel"><p>Les nouvelles arrivent bientôt (mises à jour aux 2 heures).</p></div>';
}
const tvChips = (l, note) => (l && l.length ? `<span class="tv">📺 ${l.map(esc).join(', ')}${note ? ` <i>${note}</i>` : ''}</span>` : '');
function teamBox(t) { return `<div class="tm">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}<b>${esc(t.abbrev || '')}</b><small>${esc(t.name || '')}</small></div>`; }

function habPane() {
  const h = sports?.hab; if (!h) return newsList([]);
  const nx = h.next[0], rec = h.record;
  let o = '<div class="spg">';
  if (nx) o += `<div class="spc big"><small class="lbl">Prochain match${inDays(nx.start) >= 0 ? ` · dans ${inDays(nx.start) === 0 ? "quelques heures" : inDays(nx.start) + ' j'}` : ''}</small>
    <div class="vs">${teamBox(nx.away)}<span>@</span>${teamBox(nx.home)}</div><b class="when">${esc(when(nx.start))}</b>${tvChips(nx.tv)}
    <a class="more" href="${esc(nx.link)}" target="_blank" rel="noopener">Centre du match ›</a></div>`;
  o += `<div class="spc"><small class="lbl">Derniers matchs${rec ? ` · fiche ${rec.w}-${rec.l}-${rec.otl} (${rec.pts} pts)` : ''}</small>
    ${h.last.map((g) => { const me = g.home.abbrev === 'MTL' ? g.home : g.away, op = g.home.abbrev === 'MTL' ? g.away : g.home, win = me.score > op.score;
      return `<div class="res ${win ? 'w' : 'l'}"><span class="wl">${win ? 'V' : g.period && g.period !== 'REG' ? 'DP' : 'D'}</span><span class="sc">${me.score}-${op.score}</span><span class="op">${g.home.abbrev === 'MTL' ? 'vs' : '@'} ${esc(op.abbrev)}${g.period && g.period !== 'REG' ? ` (${esc(g.period === 'OT' ? 'prol.' : 'TB')})` : ''}</span><small>${esc(when(g.start).replace(/ \d+ h \d+$/, ''))}</small>
        ${g.recap ? `<a href="${esc(g.recap)}" target="_blank" rel="noopener">▶ Résumé</a>` : `<a href="${esc(g.link)}" target="_blank" rel="noopener">Sommaire</a>`}</div>`; }).join('')}</div>`;
  o += `<div class="spc"><small class="lbl">À venir</small>${h.next.slice(1, 6).map((g) => { const home = g.home.abbrev === 'MTL', op = home ? g.away : g.home;
      return `<div class="res"><span class="op">${home ? 'vs' : '@'} ${esc(op.abbrev)}</span><small>${esc(when(g.start))}</small><span class="tvs">${esc(g.tv.join(', '))}</span></div>`; }).join('')}</div>`;
  return o + '</div>' + newsList(sports.news?.hockey);
}
function f1Pane() {
  const f = sports?.f1 || {};
  let o = '<div class="spg">';
  if (f.next) {
    const S = { FirstPractice: 'Essais 1', SecondPractice: 'Essais 2', ThirdPractice: 'Essais 3', SprintQualifying: 'Qualif. sprint', Sprint: 'Sprint', Qualifying: 'Qualifications' };
    o += `<div class="spc big"><small class="lbl">Prochain Grand Prix · manche ${esc(f.next.round)}</small><b class="when">🏁 ${esc(f.next.name)}</b><small>${esc(f.next.place)}</small>
      ${Object.entries(f.next.sessions || {}).sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => `<div class="res"><span class="op">${esc(S[k] || k)}</span><small>${esc(when(v))}</small></div>`).join('')}
      <div class="res"><span class="op"><b>Course</b></span><small><b>${esc(when(f.next.start))}</b></small></div></div>`;
  } else o += '<div class="spc big"><small class="lbl">Prochain Grand Prix</small><b class="when">🏁 Saison terminée</b><small>Le calendrier de la prochaine saison s’affichera dès sa publication.</small></div>';
  if (f.last) o += `<div class="spc"><small class="lbl">Dernier GP · ${esc(f.last.name)}</small>${f.last.podium.map((p) => `<div class="res"><span class="wl p${p.pos}">${p.pos}</span><span class="op">${esc(p.driver)}</span><small>${esc(p.team)}</small></div>`).join('')}</div>`;
  if (f.standings) o += `<div class="spc"><small class="lbl">Classement des pilotes</small>${f.standings.map((p) => `<div class="res"><span class="wl">${p.pos}</span><span class="op">${esc(p.driver)}</span><small>${esc(p.pts)} pts</small></div>`).join('')}</div>`;
  return o + '</div>' + newsList(sports?.news?.f1);
}
function nflPane() {
  const g = sports?.nfl?.games || [];
  const up = g.filter((x) => x.state !== 'post').slice(0, 6), done = g.filter((x) => x.state === 'post').slice(-6).reverse();
  const row = (x) => `<a class="res" href="${esc(x.link)}" target="_blank" rel="noopener"><span class="op">${esc(x.away?.abbrev)} @ ${esc(x.home?.abbrev)}</span>${x.state === 'post' ? `<span class="sc">${esc(x.away?.score)}-${esc(x.home?.score)}</span>` : x.state === 'in' ? `<span class="sc live">${esc(x.detail)}</span>` : `<small>${esc(when(x.start))}</small>`}<span class="tvs">${esc((x.tv || []).join(', '))}</span></a>`;
  return `<div class="spg"><div class="spc"><small class="lbl">NFL · semaine ${esc(sports?.nfl?.week || '')} · à venir <i>(télé É.-U.)</i></small>${up.map(row).join('') || '<div class="empty">Aucun match à venir</div>'}</div>
    <div class="spc"><small class="lbl">Résultats</small>${done.map(row).join('') || '<div class="empty">Pas encore de résultat</div>'}</div></div>` + newsList(sports?.news?.football);
}
function newsBox() {
  const tabs = [['actu', '📰 Actualité'], ['hab', '🏒 Canadiens'], ['f1', '🏎️ F1'], ['foot', '🏈 Football']];
  const tab = ui.newsTab || 'actu';
  let body;
  if (tab === 'actu') {
    const cats = [...new Set(news.items.map((n) => n.cat))], f = ui.newsCat || 'Tout';
    body = (cats.length > 1 ? `<div class="filters" style="margin:0 0 10px">${['Tout', ...cats].map((c) => `<button data-newscat="${esc(c)}" class="${f === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>` : '') + newsList(news.items.filter((n) => f === 'Tout' || n.cat === f));
  } else body = { hab: habPane, f1: f1Pane, foot: nflPane }[tab]();
  return `<div class="newsh"><h2>Nouvelles et sport</h2><div class="seg sm">${tabs.map(([k, n]) => `<button data-newstab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>${body}`;
}
setInterval(() => { loadNews(); loadSports(); }, 30 * 60 * 1000);

// ---------- Tâches perso ----------
function viewPerso() {
  const t = today(), tS = ymd(t), v = ui.rview || 'today';
  const all = live().filter((i) => i.type === 'perso'), open = all.filter((i) => !i.done);
  const smart = [
    ['today', "Aujourd'hui", '📅', '#007aff', open.filter((i) => i.due && i.due <= tS)],
    ['sched', 'Programmés', '🗓️', '#ff3b30', open.filter((i) => i.due)],
    ['all', 'Tous', '🗂️', '#3a3a3c', open],
    ['flag', 'Avec drapeau', '🚩', '#ff9500', open.filter((i) => i.flag)],
    ['done', 'Terminés', '✓', '#8e8e93', all.filter((i) => i.done)],
  ];
  const ls = lists();
  let side = `<div class="rtiles">${smart.map(([k, n, e, c, l]) => `<button class="rtile ${v === k ? 'on' : ''}" data-rview="${k}" style="--c:${c}"><i>${e}</i><b>${k === 'done' ? '' : l.length}</b><span>${n}</span></button>`).join('')}</div>
    <div class="rlh">Mes listes</div><div class="rlists">${ls.map((l) => `<button class="rlist ${v === 'list:' + l.id ? 'on' : ''}" data-rview="list:${l.id}" style="--c:${l.color}"><i></i><span>${esc(l.name)}</span><b>${open.filter((i) => (i.list || 'perso') === l.id).length}</b></button>`).join('')}</div>
    <button class="radl" data-act="addList">＋ Ajouter une liste</button>
    <button class="radl" data-act="notifOn">🔔 Activer les notifications</button>`;
  const row = (i, showList) => {
    const late = i.due && !i.done && i.due < tS, l = listOf(i);
    const when = i.due ? (i.due === tS ? "Aujourd'hui" : i.due === ymd(addDays(t, 1)) ? 'Demain' : i.due === ymd(addDays(t, -1)) ? 'Hier' : fmtLong(parse(i.due))) + (i.time ? ', ' + i.time.replace(':', ' h ').replace(' h 00', ' h') : '') : '';
    const meta = [when && `<span class="${late ? 'late' : ''}">${esc(when)}</span>`, i.recur && i.recur !== 'none' ? '🔁' : '', alertTime(i) ? '⏰' : '', showList ? `<span style="color:${l.color}">${esc(l.name)}</span>` : ''].filter(Boolean).join(' · ');
    return `<div class="rrow ${i.done ? 'done' : ''}" style="--c:${l.color}" data-edit="${i.id}"><button class="rck" data-toggle="${i.id}" aria-label="Terminé"></button>
      <div class="rb"><div class="rt">${i.prio ? `<em>${'!'.repeat(i.prio)}</em> ` : ''}${esc(i.title)}</div>${i.notes ? `<div class="rn">${esc(i.notes.split('\n')[0])}</div>` : ''}${meta ? `<div class="rm">${meta}</div>` : ''}</div>${i.flag ? '<span class="rf">🚩</span>' : ''}</div>`;
  };
  let title, color, body = '', addList = 'perso', addDue = '';
  const sm = smart.find((x) => x[0] === v);
  if (sm) {
    [, title, , color] = sm; const l = sm[4];
    if (v === 'sched') {
      const late = l.filter((i) => i.due < tS), byDay = {};
      l.filter((i) => i.due >= tS).sort(byDue).forEach((i) => (byDay[i.due] = byDay[i.due] || []).push(i));
      if (late.length) body += `<div class="rgh late">En retard</div>${late.sort(byDue).map((i) => row(i, true)).join('')}`;
      for (const [d, li] of Object.entries(byDay)) body += `<div class="rgh">${d === tS ? "Aujourd'hui" : esc(fmtLong(parse(d)))}</div>${li.map((i) => row(i, true)).join('')}`;
    } else if (v === 'all') {
      for (const ll of ls) { const li = l.filter((i) => (i.list || 'perso') === ll.id); if (li.length) body += `<div class="rgh" style="color:${ll.color}">${esc(ll.name)}</div>${li.sort(byDue).map((i) => row(i)).join('')}`; }
    } else if (v === 'done') body = l.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 60).map((i) => row(i, true)).join('');
    else body = l.sort(byDue).map((i) => row(i, true)).join('');
    if (v === 'today') addDue = tS;
  } else {
    const l = ls.find((x) => 'list:' + x.id === v) || ls[0]; title = l.name; color = l.color; addList = l.id;
    const li = all.filter((i) => (i.list || 'perso') === l.id);
    body = li.filter((i) => !i.done).sort(byDue).map((i) => row(i)).join('');
    const nd = li.filter((i) => i.done).length;
    if (nd) body += `<button class="rshow" data-act="toggleDone">${ui.showDone ? 'Masquer' : 'Afficher'} les terminés (${nd})</button>` + (ui.showDone ? li.filter((i) => i.done).map((i) => row(i)).join('') : '');
  }
  const cnt = sm ? sm[4].length : all.filter((i) => !i.done && (i.list || 'perso') === addList).length;
  const main = `<div class="rhead" style="--c:${color}"><h1>${esc(title)}</h1><b>${cnt}</b>${!sm ? `<button class="rmore" data-act="editList" data-id="${addList}" title="Modifier la liste">⋯</button>` : ''}</div>
    <div class="rbody">${body || '<div class="rempty">Aucun rappel</div>'}
    ${v !== 'done' ? `<div class="rrow radd" style="--c:${color}"><span class="rck"></span><input id="raddIn" data-list="${addList}" data-due="${addDue}" placeholder="Nouveau rappel" autocomplete="off"></div>` : ''}</div>`;
  return `<div class="rapp"><aside class="rside">${side}</aside><section class="rmain">${main}</section></div>`;
}

// Ajout rapide (Entrée) et gestion des listes
document.addEventListener('keydown', (e) => {
  const inp = e.target.closest && e.target.closest('#raddIn');
  if (!inp || e.key !== 'Enter' || !inp.value.trim()) return;
  e.preventDefault();
  upsertItem({ id: uid(), type: 'perso', title: inp.value.trim(), courseId: null, list: inp.dataset.list || 'perso', due: inp.dataset.due || '', time: '', notes: '', done: false, recur: 'none', alert: '' });
  touch(); setTimeout(() => document.getElementById('raddIn')?.focus(), 30);
});
const LIST_COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#5856d6', '#af52de', '#a2845e', '#8e8e93'];
function openList(id) {
  const dlg = $('#dlg'), form = $('#dlgForm'), ex = id && lists().find((x) => x.id === id);
  const l = ex ? { ...ex } : { id: uid(), name: '', color: LIST_COLORS[lists().length % LIST_COLORS.length] };
  form.innerHTML = `<h3>${ex ? 'Modifier la liste' : 'Nouvelle liste'}</h3>
    <div class="fgrid"><div class="f wide"><label>Nom</label><input name="name" required value="${esc(l.name)}" placeholder="Épicerie, Travail, Maison…"></div>
    <div class="f wide"><label>Couleur</label><div class="lcols">${LIST_COLORS.map((c) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === l.color ? 'checked' : ''}><i></i></label>`).join('')}<input type="color" name="color2" value="${esc(l.color)}" title="Autre couleur"></div></div></div>
    <p style="font-size:12px;color:var(--mut);margin:8px 0 0">Chaque liste est aussi un calendrier (à cocher dans Calendrier).</p>
    <div class="btns">${ex && id !== 'perso' ? '<button type="button" class="btn bad" data-act="del">Supprimer</button>' : ''}<span class="sp"></span><button type="button" class="btn ghost" data-act="cancel">Annuler</button><button class="btn">Enregistrer</button></div>`;
  form.onchange = (e) => { if (e.target.name === 'color2') form.querySelectorAll('[name=color]').forEach((r) => (r.checked = false)); };
  form.onsubmit = (e) => {
    e.preventDefault(); const f = new FormData(form);
    l.name = (f.get('name') || '').trim(); l.color = f.get('color') || f.get('color2') || l.color;
    const all = lists().filter((x) => x.id !== l.id); data.settings = { ...data.settings, lists: [...all, l].sort((a, b) => (a.id === 'perso' ? -1 : b.id === 'perso' ? 1 : 0)), updatedAt: now() };
    ui.rview = 'list:' + l.id; dlg.close(); touch();
  };
  form.onclick = (e) => {
    const a = e.target.dataset.act;
    if (a === 'cancel') dlg.close();
    if (a === 'del' && confirm('Supprimer la liste ? Ses rappels vont dans « Rappels ».')) {
      data.items.forEach((i) => { if (i.list === l.id) { i.list = 'perso'; i.updatedAt = now(); } });
      data.settings = { ...data.settings, lists: lists().filter((x) => x.id !== l.id), updatedAt: now() }; ui.rview = 'today'; dlg.close(); touch();
    }
  };
  dlg.showModal();
}

// ---------- Notes : seuil de passage propre à chaque cours ----------
const passOf = (c) => (Number(c.pass) > 0 ? Number(c.pass) : 50);

function courseGrades(cid) {
  const l = live().filter((i) => i.courseId === cid && isEval(i) && Number(i.weight) > 0).sort(byDue);
  const sum = l.reduce((a, i) => a + Number(i.weight), 0), base = sum ? Math.max(sum, 100) : 0; // pondérations manquantes = reste à venir
  const g = l.filter((i) => i.grade !== undefined && i.grade !== null && i.grade !== '');
  const wDone = g.reduce((a, i) => a + Number(i.weight), 0);
  const pts = g.reduce((a, i) => a + (Number(i.grade) * Number(i.weight)) / 100, 0);
  const avg = wDone ? (pts / wDone) * 100 : null;
  return { l, base, wDone, pts, avg };
}

// Note moyenne requise sur ce qui reste pour atteindre le seuil
function passInfo(c, g) {
  const p = passOf(c), restW = Math.max(0, g.base - g.wDone);
  if (!g.base) return { cls: '', txt: 'Entre la pondération (%) de chaque évaluation pour calculer ce qu’il te faut.' };
  const need = restW ? (((p * g.base) / 100 - g.pts) / restW) * 100 : null;
  if (restW === 0) return g.pts / g.base * 100 >= p ? { cls: 'ok', txt: `✓ Cours réussi (${(g.pts / g.base * 100).toFixed(1)} %)` } : { cls: 'bad', txt: `✗ Sous le seuil (${(g.pts / g.base * 100).toFixed(1)} %)` };
  if (need <= 0) return { cls: 'ok', need: 0, txt: `✓ Déjà assuré : tu passes même avec 0 sur le reste` };
  if (need > 100) return { cls: 'bad', need, txt: `✗ Il faudrait ${need.toFixed(0)} % sur les ${restW} % restants` };
  return { cls: need >= 75 ? 'warn' : '', need, txt: `Il te faut ${need.toFixed(0)} % de moyenne sur les ${restW} % restants pour passer` };
}

function viewNotes() {
  const rows = activeCourses().map((c) => ({ c, g: courseGrades(c.id) })).map((r) => ({ ...r, p: passInfo(r.c, r.g) }));
  const sure = rows.filter((r) => r.p.cls === 'ok').length;
  let h = hello('Notes', 'Ce qu’il te faut pour passer chaque cours');
  h += `<div class="kpis three"><div class="kpi green"><div class="kic">✅</div><b>${sure} / ${rows.length}</b><small>Cours assurés</small><em>seuil atteint</em></div>
    <div class="kpi pink"><div class="kic">🎯</div><b>${rows.filter((r) => r.p.cls === 'warn' || r.p.cls === 'bad').length}</b><small>À surveiller</small><em>75 % et plus requis</em></div>
    <div class="kpi blue"><div class="kic">✏️</div><b>${rows.reduce((a, r) => a + r.g.l.filter((i) => i.grade !== undefined && i.grade !== '' && i.grade !== null).length, 0)}</b><small>Notes entrées</small><em>sur ${rows.reduce((a, r) => a + r.g.l.length, 0)} évaluations</em></div></div>`;
  h += '<div class="ngrid">';
  for (const { c, g, p } of rows) {
    const all = live().filter((i) => i.courseId === c.id && isEval(i)).sort(byDue);
    h += `<section class="ncard" style="--c:${c.color}"><header><div><b>${esc(c.code)}</b><small>${esc(cname(c))}</small></div>
      <div class="ring" style="--p:${g.avg === null ? 0 : Math.round(g.avg)};--c:${c.color}"><span>${g.avg === null ? '·' : Math.round(g.avg) + '%'}</span></div></header>
      <p class="nsum">${g.avg === null ? 'Aucune note encore.' : `Moyenne actuelle <b>${g.avg.toFixed(1)} %</b> sur ${g.wDone} % évalué`}</p>
      <div class="ntgt"><label>Seuil de passage du cours<input type="number" min="0" max="100" data-pass="${c.id}" value="${passOf(c)}"> %</label></div>
      <p class="nneed ${p.cls}">${esc(p.txt)}</p>
      <div class="nlist">${all.length ? all.map((i) => `<div class="nrow"><span class="nt" data-edit="${i.id}">${ic(i.type)} ${esc(i.title)}</span><span class="nw"><input class="wt" type="number" min="0" max="100" step="0.5" inputmode="decimal" placeholder="?" data-weight="${i.id}" value="${esc(i.weight ?? '')}"> %</span>
        <input type="number" min="0" max="100" step="0.1" inputmode="decimal" placeholder="note" data-grade="${i.id}" value="${esc(i.grade ?? '')}"></div>`).join('') : '<div class="empty">Aucune évaluation pour ce cours. Ajoute-les dans Évaluations ou avec le script Brio.</div>'}</div></section>`;
  }
  return h + '</div>';
}

// ---------- Pomodoro ----------
const POMO = { focus: 25, pause: 5 };
const pDur = (m) => (m === 'focus' ? Number(pomo.fm) || POMO.focus : Number(pomo.pm) || POMO.pause);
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
const HOURGLASS = `<svg viewBox="0 0 48 48" aria-label="Sablier"><defs>
<linearGradient id="hgS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ea2ff"/><stop offset="1" stop-color="#3f6ae8"/></linearGradient>
<linearGradient id="hgC" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f56d6"/><stop offset=".5" stop-color="#5b86ff"/><stop offset="1" stop-color="#2f56d6"/></linearGradient></defs>
<path d="M13 9C13 18 21 21 21 24S13 30 13 39H35C35 30 27 27 27 24S35 18 35 9Z" fill="#eef3ff" stroke="#9db8ff" stroke-width="1.4"/>
<path class="hg-top" d="M16.2 13H31.8C30.8 18 25.6 20.4 24 22.2 22.4 20.4 17.2 18 16.2 13Z" fill="url(#hgS)"/>
<line class="hg-flow" x1="24" y1="22" x2="24" y2="35" stroke="#4f7cff" stroke-width="1.3" stroke-dasharray="2 2"/>
<path d="M15.6 38.2C17 33.6 20.6 31.6 24 31.6S31 33.6 32.4 38.2Z" fill="url(#hgS)"/>
<path d="M16.5 11C17 16 20 18.5 22 20.5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>
<rect x="8" y="4" width="32" height="5.5" rx="2.75" fill="url(#hgC)"/><rect x="8" y="38.5" width="32" height="5.5" rx="2.75" fill="url(#hgC)"/></svg>`;
function pomoHtml() {
  const l = pomoLeft(), c = course(pomo.courseId), wk = studyWeek(pomo.courseId);
  return `<div class="pomo ${pomo.mode}${pomo.running ? ' running' : ''}" style="--c:${c ? c.color : '#4f7cff'}"><div class="ptom">${pomo.mode === 'focus' ? HOURGLASS : '☕'}</div>
    <div class="pseg"><button data-act="pomoFocus" class="${pomo.mode === 'focus' ? 'on' : ''}">Focus</button><button data-act="pomoBreak" class="${pomo.mode === 'pause' ? 'on' : ''}">Pause</button></div>
    <b class="ptime">${pomo.mode === 'focus' ? 'Focus' : 'Pause'} ${pad(Math.floor(l / 60))}:${pad(l % 60)}</b>
    <select data-pomocourse aria-label="Cours" class="csel">${'<option value="">Tous les cours</option>' + courseOptions(pomo.courseId)}</select>
    <div class="pdur"><label>Focus<select data-pomomin="fm" ${pomo.running ? 'disabled' : ''}>${[15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120].map((m) => `<option value="${m}" ${m === pDur('focus') ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
    <label>Pause<select data-pomomin="pm" ${pomo.running ? 'disabled' : ''}>${[5, 10, 15, 20, 30].map((m) => `<option value="${m}" ${m === pDur('pause') ? 'selected' : ''}>${m} min</option>`).join('')}</select></label></div>
    <small>${esc(c ? c.code : 'Total')} · ${hm(wk)} cette sem.</small>
    <div class="pbtns"><button class="btn" data-act="pomoGo">${pomo.running ? '⏸ Suspendre' : pomo.left < pDur(pomo.mode) * 60 ? '▶ Reprendre' : '▶ Démarrer'}</button><button class="btn ghost" data-act="pomoReset" aria-label="Réinitialiser">↺</button></div></div>`;
}
function renderPomo() { document.querySelectorAll('#pomoSide,.pomo-slot').forEach((el) => (el.innerHTML = pomoHtml())); }
function pomoAct(a) {
  if (a === 'pomoGo') {
    if (pomo.running) { pomo.left = pomoLeft(); pomo.running = false; }
    else { pomo.running = true; pomo.endAt = Date.now() + pomo.left * 1000; }
  } else if (a === 'pomoFocus' || a === 'pomoBreak') {
    // Choisir Focus ou Pause : le minuteur repart du début de ce mode (le focus déjà fait est compté)
    const m = a === 'pomoFocus' ? 'focus' : 'pause';
    if (pomo.mode === 'focus' && m !== 'focus') logStudy(Math.floor((pDur('focus') * 60 - pomoLeft()) / 60));
    if (pomo.mode !== m || !pomo.running) { pomo.mode = m; pomo.running = false; pomo.left = pDur(m) * 60; }
  } else if (a === 'pomoReset') {
    if (pomo.mode === 'focus') logStudy(Math.floor((pDur('focus') * 60 - pomoLeft()) / 60));
    pomo.mode = 'focus'; pomo.running = false; pomo.left = pDur('focus') * 60;
  }
  savePomo(); renderPomo();
}
setInterval(() => {
  if (!pomo.running) return;
  const l = pomoLeft();
  document.querySelectorAll('.ptime').forEach((el) => (el.textContent = `${pomo.mode === 'focus' ? 'Focus' : 'Pause'} ${pad(Math.floor(l / 60))}:${pad(l % 60)}`));
  if (l > 0) return;
  if (pomo.mode === 'focus') { logStudy(pDur('focus')); notify('⏳ Focus terminé', `Prends ${pDur('pause')} minutes de pause.`); pomo.mode = 'pause'; }
  else { notify('☕ Pause terminée', `On repart pour ${pDur('focus')} minutes ?`); pomo.mode = 'focus'; }
  pomo.running = false; pomo.left = pDur(pomo.mode) * 60; savePomo(); renderPomo();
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
    const at = alertTime(i);
    if (i.deleted || i.done || !at || seen[i.id] === at) continue;
    if (new Date(at).getTime() <= nowMs && nowMs - new Date(at).getTime() < 3 * 864e5) { notify('⏰ ' + i.title, [course(i.courseId)?.code, i.due && rel(i).txt, i.time].filter(Boolean).join(' · ')); seen[i.id] = at; changed = true; }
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
    const cs = allCourses().filter((c) => m(c.code) || m(c.name) || m(c.short) || m(c.prof)).slice(0, 5);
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
  if (d.rview) { ui.rview = d.rview; render(); return true; }
  if (d.calhide) { ui.calHide = { ...(ui.calHide || {}), [d.calhide]: !(ui.calHide || {})[d.calhide] }; saveUi(); render(); return true; }
  if (d.loadf) { ui.loadF = d.loadf; render(); return true; }
  if (d.loadoff) { ui.loadOff = (ui.loadOff || 0) + Number(d.loadoff); render(); return true; }
  if (d.lwk !== undefined) { ui.wk = Number(d.lwk); ui.dash = 'semaine'; render(); return true; }
  if (d.wk !== undefined) { ui.wk = d.wk === '0' ? 0 : (ui.wk || 0) + Number(d.wk); ui.dash = 'semaine'; render(); return true; }
  if (d.dash) { ui.dash = d.dash; if (ui.tab !== 'accueil') ui.tab = 'accueil'; render(); return true; }
  if (d.mini) { const b = ui.mini ? parse(ui.mini) : today(); ui.mini = ymd(new Date(b.getFullYear(), b.getMonth() + Number(d.mini), 1)); render(); return true; }
  if (d.mday) { ui.tab = 'calendrier'; ui.cal = 'jour'; ui.sel = d.mday; window.scrollTo(0, 0); render(); return true; }
  if (d.calgo) { ui.tab = 'calendrier'; ui.cal = d.calgo; window.scrollTo(0, 0); render(); return true; }
  if (d.slot) { openItem(null, { due: d.slot.split('T')[0], time: d.slot.split('T')[1], type: 'perso', courseId: '' }); return true; }
  if (d.newstab) { ui.newsTab = d.newstab; render(); return true; }
  if (d.newscat) { ui.newsCat = d.newscat; render(); return true; }
  if (d.week) { ui.tab = 'calendrier'; ui.cal = 'semaine'; ui.sel = d.week; window.scrollTo(0, 0); render(); return true; }
  switch (d.act) {
    case 'search': openSearch(); return true;
    case 'notifs': openNotifs(); return true;
    case 'notifOn': askNotif(); return true;
    case 'add': openItem(); return true;
    case 'delMascot': { const s = { ...data.settings, updatedAt: now() }; delete s.mascotImg; data.settings = s; touch(); return true; }
    case 'pomoGo': case 'pomoReset': case 'pomoFocus': case 'pomoBreak': pomoAct(d.act); return true;
  }
  return false;
}
function extraChange(el) {
  const d = el.dataset;
  if (d.grade) {
    const it = data.items.find((x) => x.id === d.grade); if (!it) return true;
    it.grade = el.value === '' ? '' : Math.max(0, Math.min(100, Number(el.value))); upsertItem(it); touch(); return true;
  }
  if (d.weight) {
    const it = data.items.find((x) => x.id === d.weight); if (!it) return true;
    it.weight = el.value === '' ? '' : Math.max(0, Math.min(100, Number(el.value))); upsertItem(it); touch(); return true;
  }
  if (d.pass) {
    const c = data.courses.find((x) => x.id === d.pass); if (!c) return true;
    c.pass = Math.max(0, Math.min(100, Number(el.value) || 0)); c.updatedAt = now(); touch(); return true;
  }
  if (el.id === 'mascFile') { readMascot(el.files[0]); return true; }
  if (d.pomocourse !== undefined) { pomo.courseId = el.value; savePomo(); renderPomo(); return true; }
  if (d.pomomin) { pomo[d.pomomin] = Number(el.value); if (!pomo.running) pomo.left = pDur(pomo.mode) * 60; savePomo(); renderPomo(); return true; }
  return false;
}

// Balayage gauche/droite (doigt ou pavé tactile) sur la boîte de la semaine
(() => {
  let x0 = null, y0 = 0, lock = 0;
  const go = (n) => { ui.wk = (ui.wk || 0) + n; ui.dash = 'semaine'; render(); };
  document.addEventListener('touchstart', (e) => { const b = e.target.closest('.wkswipe'); x0 = b ? e.touches[0].clientX : null; y0 = b ? e.touches[0].clientY : 0; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener('wheel', (e) => {
    if (!e.target.closest('.wkswipe') || Math.abs(e.deltaX) < 30 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5) return;
    const now = Date.now(); if (now - lock < 600) return; lock = now; go(e.deltaX > 0 ? 1 : -1);
  }, { passive: true });
})();
