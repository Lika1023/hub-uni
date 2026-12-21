/* Hub Uni : défis du jour (quiz de culture générale, mots croisés de définitions, jeu du mot) + streak.
   Le contenu du jour est le même sur tous les appareils (tirage déterministe selon la date). */
'use strict';

// ---------- Tirage déterministe ----------
function seedRng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
const shuffled = (arr, rnd) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dayNum = (s) => Math.round(parse(s).getTime() / 86400000);
const gToday = () => ymd(today());

// Quiz : 5 questions/jour, ordre fixe mélangé une fois pour toutes, sans répétition avant d'avoir tout vu
function quizOf(s) {
  const order = shuffled(G_QUIZ.map((_, k) => k), seedRng('quiz-ordre'));
  const n = dayNum(s) * 5, rnd = seedRng('quiz-' + s);
  return [0, 1, 2, 3, 4].map((k) => {
    const [q, opts] = G_QUIZ[order[(n + k) % order.length]];
    const idx = shuffled([0, 1, 2, 3], rnd);
    return { q, opts: idx.map((i) => opts[i]), good: idx.indexOf(0) };
  });
}
function wordOf(s) {
  const order = shuffled(G_ANS.map((_, k) => k), seedRng('mot-ordre'));
  return G_ANS[order[dayNum(s) % order.length]].toUpperCase();
}

// Mots croisés (niveau difficile) : 8 à 10 définitions (Québec, culture G, actualité) qui se croisent dans une grille 11 x 11
const CW_MAX = 10, CW_MIN = 8, CW_REVEALS = 3;
const crossCache = {};
function crossOf(s) { return crossCache[s] || (crossCache[s] = buildCross(s)); }
function buildCross(s) {
  const N = 11;
  for (let attempt = 0; attempt < 60; attempt++) {
    const rnd = seedRng(`croise2-${s}-${attempt}`);
    const bank = shuffled(G_CROSS, rnd).filter(([w]) => w.length <= N);
    const grid = [...Array(N)].map(() => Array(N).fill(''));
    const placed = [];
    const at = (r, c) => (r >= 0 && r < N && c >= 0 && c < N ? grid[r][c] : '');
    const fits = (w, r, c, dr, dc) => {
      if (r < 0 || c < 0 || r + dr * (w.length - 1) >= N || c + dc * (w.length - 1) >= N) return -1;
      if (at(r - dr, c - dc) || at(r + dr * w.length, c + dc * w.length)) return -1;
      let cross = 0;
      for (let k = 0; k < w.length; k++) {
        const rr = r + dr * k, cc = c + dc * k, g = grid[rr][cc];
        if (g) { if (g !== w[k]) return -1; cross++; }
        else if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return -1;
      }
      return cross;
    };
    const put = (w, clue, fact, r, c, dr, dc) => { for (let k = 0; k < w.length; k++) grid[r + dr * k][c + dc * k] = w[k]; placed.push({ w, clue, fact, r, c, dir: dr ? 'v' : 'h' }); };
    const first = bank.find(([w]) => w.length >= 8);
    put(first[0], first[1], first[2], 5, Math.floor((N - first[0].length) / 2), 0, 1);
    for (const [w, clue, fact] of bank) {
      if (placed.length >= CW_MAX) break;
      if (placed.some((p) => p.w === w)) continue;
      const opts = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const x = fits(w, r, c, dr, dc); if (x > 0) opts.push([r, c, dr, dc, x]);
      }
      if (!opts.length) continue;
      opts.sort((a, b) => b[4] - a[4] || rnd() - 0.5);
      put(w, clue, fact, ...opts[0].slice(0, 4));
    }
    if (placed.length >= CW_MIN) {
      // Numérotation classique : gauche à droite, haut en bas
      const starts = [...new Set(placed.map((p) => p.r * N + p.c))].sort((a, b) => a - b);
      placed.forEach((p) => (p.n = starts.indexOf(p.r * N + p.c) + 1));
      return { N, grid, words: placed.sort((a, b) => a.n - b.n) };
    }
  }
  return null;
}

// ---------- État : progression locale du jour + résumé synchronisé (data.games) ----------
const gKey = (s) => 'hubuni.jeu.' + s;
const gState = (s) => { try { return JSON.parse(localStorage.getItem(gKey(s))) || {}; } catch { return {}; } };
const gSave = (s, st) => localStorage.setItem(gKey(s), JSON.stringify(st));
const gSummary = (s) => (data.games || []).find((g) => g.id === s) || { id: s };
function gMark(s, patch) {
  data.games = data.games || [];
  const g = { ...gSummary(s), ...patch, updatedAt: now() };
  const i = data.games.findIndex((x) => x.id === s);
  if (i >= 0) data.games[i] = g; else data.games.push(g);
  saveLocal(); scheduleSync();
}
const allDone = (g) => g && g.quiz != null && g.cross && g.word;
function streak() {
  let n = 0, d = today();
  if (!allDone(gSummary(ymd(d)))) d = addDays(d, -1); // la journée en cours ne casse pas la série
  while (allDone(gSummary(ymd(d)))) { n++; d = addDays(d, -1); }
  return n;
}
function bestStreak() {
  const days = (data.games || []).filter(allDone).map((g) => dayNum(g.id)).sort((a, b) => a - b);
  let best = 0, cur = 0;
  days.forEach((d, k) => { cur = k && d === days[k - 1] + 1 ? cur + 1 : 1; best = Math.max(best, cur); });
  return best;
}

// ---------- Carte du tableau de bord ----------
function gamesCard() {
  const g = gSummary(gToday()), st = streak();
  const pill = (k, icon, label, done, txt) => `<button class="gp ${done ? 'ok' : ''}" data-game="${k}">${icon}<span>${label}</span><small>${done ? txt || '✓' : 'à faire'}</small></button>`;
  return `<div class="box gcard"><div class="boxh"><h2>${em('nav.jeux', '🧩')} Défis du jour</h2><span class="streak ${st ? 'on' : ''}">🔥 ${st}</span></div>
    <div class="gps">${pill('quiz', em('jeu.quiz', '🧠'), 'Quiz', g.quiz != null, `${g.quiz}/5`)}${pill('cross', em('jeu.cross', '✏️'), 'Mots croisés', g.cross)}${pill('word', em('jeu.word', '🔤'), 'Mot du jour', g.word, g.word === 'perdu' ? '✗' : `${g.word}/6`)}</div>
    <p class="gsub">${allDone(g) ? 'Bravo, défis complétés aujourd’hui ✨' : st ? `Fais les 3 défis pour garder ta série de ${st} jour${st > 1 ? 's' : ''}.` : 'Fais les 3 défis pour lancer ta série.'}</p></div>`;
}

// ---------- Page Défis ----------
function viewJeux() {
  const s = gToday(), g = gSummary(s), st = streak();
  if (ui.game) return `<div class="btns" style="justify-content:flex-start;margin:0 0 12px"><button class="btn ghost" data-game="">‹ défis</button></div>` + ({ quiz: quizView, cross: crossView, word: wordView }[ui.game] || (() => ''))(s);
  let h = hello('Défis du jour', `${fmtLong(today())} · un nouveau quiz, des mots croisés et un mot chaque jour`);
  h += `<div class="kpis three"><div class="kpi pink"><div class="kic">🔥</div><b>${st}</b><small>Série en cours</small><em>les 3 défis chaque jour</em></div>
    <div class="kpi violet"><div class="kic">🏆</div><b>${bestStreak()}</b><small>Meilleure série</small><em>record</em></div>
    <div class="kpi green"><div class="kic">✅</div><b>${(data.games || []).filter(allDone).length}</b><small>Jours complétés</small><em>au total</em></div></div>`;
  const card = (k, icon, title, sub, done, res) => `<button class="gbig ${done ? 'ok' : ''}" data-game="${k}"><span class="gi">${icon}</span><b>${title}</b><small>${sub}</small><em>${done ? res : 'Jouer ›'}</em></button>`;
  h += `<div class="gbigs">${card('quiz', em('jeu.quiz', '🧠'), 'Quiz culture générale', '5 questions', g.quiz != null, `✓ ${g.quiz}/5`)}
    ${card('cross', em('jeu.cross', '✏️'), 'Mots croisés', 'Niveau difficile : Québec, culture G et actualité', g.cross, '✓ Complété')}
    ${card('word', em('jeu.word', '🔤'), 'Mot du jour', 'Devine le mot de 5 lettres en 6 essais', g.word, g.word === 'perdu' ? `✗ C’était ${wordOf(s)}` : `✓ En ${g.word} essai${g.word > 1 ? 's' : ''}`)}</div>`;
  return h;
}

// Quiz
function quizView(s) {
  const qs = quizOf(s), st = gState(s), a = st.quiz || [];
  const done = a.length >= qs.length, score = a.filter((x, k) => x === qs[k].good).length;
  let h = `<div class="game"><h1 class="gt">${em('jeu.quiz', '🧠')} Quiz du jour</h1><p class="gsub">${done ? `Score : <b>${score}/5</b>` : `Question ${a.length + 1} sur 5`}</p>`;
  qs.forEach((q, k) => {
    if (k > a.length) return;
    const ans = a[k];
    h += `<div class="qq"><b>${k + 1}. ${esc(q.q)}</b><div class="qo">${q.opts.map((o, i) => {
      const cls = ans == null ? '' : i === q.good ? 'good' : i === ans ? 'bad' : 'dim';
      return `<button class="${cls}" ${ans == null ? `data-qa="${k}:${i}"` : 'disabled'}>${esc(o)}</button>`;
    }).join('')}</div></div>`;
  });
  return h + (done ? '<div class="btns" style="justify-content:flex-start"><button class="btn" data-game="">Retour aux défis</button></div>' : '') + '</div>';
}
function quizAnswer(s, k, i) {
  const qs = quizOf(s), st = gState(s); st.quiz = st.quiz || [];
  if (st.quiz.length !== k) return;
  st.quiz.push(i); gSave(s, st);
  if (st.quiz.length === qs.length) { const sc = st.quiz.filter((x, j) => x === qs[j].good).length; gMark(s, { quiz: sc }); toast(`Quiz terminé : ${sc}/5`); }
  render();
}

// Mots croisés
function crossView(s) {
  const cw = crossOf(s); if (!cw) return '<div class="panel"><p>Grille indisponible aujourd’hui.</p></div>';
  const st = gState(s), fill = st.cw || {}, done = gSummary(s).cross, sel = ui.cwSel || { r: cw.words[0].r, c: cw.words[0].c, dir: cw.words[0].dir };
  const left = CW_REVEALS - (st.reveals || 0);
  const nums = {}; cw.words.forEach((w) => (nums[w.r * cw.N + w.c] = w.n));
  const cur = cw.words.find((w) => w.dir === sel.dir && (w.dir === 'h' ? w.r === sel.r && sel.c >= w.c && sel.c < w.c + w.w.length : w.c === sel.c && sel.r >= w.r && sel.r < w.r + w.w.length));
  const inCur = (r, c) => cur && (cur.dir === 'h' ? r === cur.r && c >= cur.c && c < cur.c + cur.w.length : c === cur.c && r >= cur.r && r < cur.r + cur.w.length);
  let grid = '';
  for (let r = 0; r < cw.N; r++) for (let c = 0; c < cw.N; c++) {
    const L = cw.grid[r][c], v = done ? L : fill[`${r},${c}`] || '';
    grid += L ? `<div class="cwc ${inCur(r, c) ? 'hl' : ''} ${sel.r === r && sel.c === c ? 'cur' : ''} ${st.checked && v && v !== L ? 'wrong' : ''} ${done ? 'ok' : ''}" data-cw="${r},${c}">${nums[r * cw.N + c] ? `<i>${nums[r * cw.N + c]}</i>` : ''}${esc(v)}</div>` : '<div class="cwx"></div>';
  }
  const list = (dir, t) => `<div><h3>${t}</h3>${cw.words.filter((w) => w.dir === dir).map((w) => `<p class="${cur === w ? 'on' : ''}" data-cwgo="${w.r},${w.c},${w.dir}"><b>${w.n}.</b> ${esc(w.clue)} <small>(${w.w.length})</small></p>`).join('')}</div>`;
  return `<div class="game"><h1 class="gt">${em('jeu.cross', '✏️')} Mots croisés du jour</h1><p class="gsub">${done ? 'Grille complétée ✓' : 'Clique une case, tape les lettres. Clique à nouveau pour changer de sens.'}</p>
    ${cur ? `<div class="cwclue"><b>${cur.n} ${cur.dir === 'h' ? 'horizontal' : 'vertical'}</b> ${esc(cur.clue)}</div>` : ''}
    <div class="cwwrap"><div class="cwg" style="--n:${cw.N}">${grid}</div><div class="cwl">${list('h', 'Horizontal')}${list('v', 'Vertical')}</div></div>
    ${done ? '' : `<div class="kb">${KB.map((r) => `<div>${[...r.replace('⏎', '')].map((k) => `<button data-key="${k}" class="${k === '⌫' ? 'wide' : ''}">${k}</button>`).join('')}</div>`).join('')}</div>`}
    ${done ? '' : `<div class="btns" style="justify-content:flex-start"><button class="btn ghost" data-act="cwCheck">Vérifier</button>${left > 0 ? `<button class="btn ghost" data-act="cwReveal">Révéler une lettre (${left})</button>` : '<span class="gsub">Plus d’indices aujourd’hui</span>'}</div>`}
    ${done ? `<div class="cwfacts"><h3>💡 Le saviez-vous ?</h3>${cw.words.map((w) => `<p><b>${w.w}</b> ${esc(w.fact || '')}</p>`).join('')}</div>` : ''}</div>`;
}
function cwType(s, key) {
  const cw = crossOf(s), st = gState(s); st.cw = st.cw || {};
  const sel = ui.cwSel; if (!sel || gSummary(s).cross) return;
  const step = (d) => { const r = sel.r + (sel.dir === 'v' ? d : 0), c = sel.c + (sel.dir === 'h' ? d : 0); if (r < cw.N && c < cw.N && r >= 0 && c >= 0 && cw.grid[r][c]) ui.cwSel = { ...sel, r, c }; };
  if (key === 'Backspace') { if (st.cw[`${sel.r},${sel.c}`]) delete st.cw[`${sel.r},${sel.c}`]; else step(-1); }
  else if (/^[a-zA-ZÀ-ÿ]$/.test(key)) { st.cw[`${sel.r},${sel.c}`] = key.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); step(1); }
  else return;
  st.checked = false; gSave(s, st); cwIfDone(s, cw, st); render(); focusCw();
}
function cwIfDone(s, cw, st) {
  for (let r = 0; r < cw.N; r++) for (let c = 0; c < cw.N; c++) if (cw.grid[r][c] && st.cw[`${r},${c}`] !== cw.grid[r][c]) return;
  if (!gSummary(s).cross) { gMark(s, { cross: true }); toast('Mots croisés complétés ✨'); }
}
function focusCw() {}

// Mot du jour
const KB = ['AZERTYUIOP', 'QSDFGHJKLM', '⏎WXCVBN⌫'];
function scoreGuess(g, w) {
  const res = Array(5).fill('no'), left = {};
  for (let i = 0; i < 5; i++) { if (g[i] === w[i]) res[i] = 'ok'; else left[w[i]] = (left[w[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'ok' && left[g[i]]) { res[i] = 'mid'; left[g[i]]--; }
  return res;
}
function wordView(s) {
  const w = wordOf(s), st = gState(s), gs = st.words || [], cur = st.cur || '', sum = gSummary(s), over = !!sum.word;
  const keys = {};
  gs.forEach((g) => scoreGuess(g, w).forEach((r, i) => { const k = g[i]; if (r === 'ok' || (r === 'mid' && keys[k] !== 'ok') || !keys[k]) keys[k] = keys[k] === 'ok' ? 'ok' : r; }));
  let rows = '';
  for (let k = 0; k < 6; k++) {
    const g = gs[k], sc = g ? scoreGuess(g, w) : null, txt = g || (k === gs.length && !over ? cur : '');
    rows += `<div class="wr">${[0, 1, 2, 3, 4].map((i) => `<div class="wc ${sc ? sc[i] : txt[i] ? 'typed' : ''}">${esc(txt[i] || '')}</div>`).join('')}</div>`;
  }
  return `<div class="game"><h1 class="gt">${em('jeu.word', '🔤')} Mot du jour</h1><p class="gsub">${over ? (sum.word === 'perdu' ? `Le mot était <b>${w}</b>. À demain !` : `Trouvé en ${sum.word} essai${sum.word > 1 ? 's' : ''} 🎉`) : 'Devine le mot de 5 lettres. Vert : bonne place. Jaune : dans le mot, mauvaise place.'}</p>
    <div class="wg">${rows}</div>
    ${over ? '' : `<div class="kb">${KB.map((r) => `<div>${[...r].map((k) => `<button data-key="${k}" class="${keys[k] || ''} ${k === '⏎' || k === '⌫' ? 'wide' : ''}">${k}</button>`).join('')}</div>`).join('')}</div>`}</div>`;
}
function wordKey(s, k) {
  const w = wordOf(s), st = gState(s); st.words = st.words || []; st.cur = st.cur || '';
  if (gSummary(s).word) return;
  if (k === '⌫' || k === 'Backspace') st.cur = st.cur.slice(0, -1);
  else if (k === '⏎' || k === 'Enter') {
    if (st.cur.length < 5) return toast('Il manque des lettres');
    if (!G_DICT.has(st.cur.toLowerCase())) return toast('Mot inconnu');
    st.words.push(st.cur); st.cur = '';
    if (st.words[st.words.length - 1] === w) { gMark(s, { word: st.words.length }); toast('Bravo 🎉'); }
    else if (st.words.length >= 6) { gMark(s, { word: 'perdu' }); toast('C’était ' + w); }
  } else if (/^[A-Za-zÀ-ÿ]$/.test(k) && st.cur.length < 5) st.cur += k.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  else return;
  gSave(s, st); render();
}

// ---------- Événements ----------
function gameClick(t, d) {
  const s = gToday();
  if (d.game !== undefined) { ui.tab = 'jeux'; ui.game = d.game || null; ui.cwSel = null; window.scrollTo(0, 0); render(); if (ui.game === 'cross') focusCw(); return true; }
  if (d.qa) { const [k, i] = d.qa.split(':').map(Number); quizAnswer(s, k, i); return true; }
  if (d.key) { if (ui.game === 'cross') cwType(s, d.key === '⌫' ? 'Backspace' : d.key); else wordKey(s, d.key); return true; }
  if (d.cw) {
    const [r, c] = d.cw.split(',').map(Number), sel = ui.cwSel;
    const cw = crossOf(s);
    const has = (dir) => cw.words.some((w) => w.dir === dir && (dir === 'h' ? w.r === r && c >= w.c && c < w.c + w.w.length : w.c === c && r >= w.r && r < w.r + w.w.length));
    let dir = sel && sel.r === r && sel.c === c ? (sel.dir === 'h' ? 'v' : 'h') : sel?.dir || 'h';
    if (!has(dir)) dir = dir === 'h' ? 'v' : 'h';
    ui.cwSel = { r, c, dir }; render(); focusCw(); return true;
  }
  if (d.cwgo) { const [r, c, dir] = d.cwgo.split(','); ui.cwSel = { r: +r, c: +c, dir }; render(); focusCw(); return true; }
  if (d.act === 'cwCheck') { const st = gState(s); st.checked = true; gSave(s, st); render(); focusCw(); return true; }
  if (d.act === 'cwReveal') {
    const cw = crossOf(s), st = gState(s); st.cw = st.cw || {};
    if ((st.reveals || 0) >= CW_REVEALS) return true;
    const sel = ui.cwSel || { r: cw.words[0].r, c: cw.words[0].c };
    if (st.cw[`${sel.r},${sel.c}`] !== cw.grid[sel.r][sel.c]) st.reveals = (st.reveals || 0) + 1;
    st.cw[`${sel.r},${sel.c}`] = cw.grid[sel.r][sel.c]; gSave(s, st); cwIfDone(s, cw, st); render(); focusCw(); return true;
  }
  return false;
}
document.addEventListener('keydown', (e) => {
  if (typeof ui === 'undefined' || ui.tab !== 'jeux' || $('#dlg')?.open || e.metaKey || e.ctrlKey) return;
  if (ui.game === 'word') { if (/^[a-zA-ZÀ-ÿ]$/.test(e.key) || e.key === 'Enter' || e.key === 'Backspace') { e.preventDefault(); wordKey(gToday(), e.key); } }
  else if (ui.game === 'cross') {
    const sel = ui.cwSel;
    if (sel && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const cw = crossOf(gToday()), [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      let r = sel.r + dr, c = sel.c + dc;
      while (r >= 0 && c >= 0 && r < cw.N && c < cw.N && !cw.grid[r][c]) { r += dr; c += dc; }
      if (r >= 0 && c >= 0 && r < cw.N && c < cw.N) ui.cwSel = { r, c, dir: dr ? 'v' : 'h' };
      render(); focusCw(); return;
    }
    if (/^[a-zA-ZÀ-ÿ]$/.test(e.key) || e.key === 'Backspace') { e.preventDefault(); cwType(gToday(), e.key); }
  }
});
