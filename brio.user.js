// ==UserScript==
// @name         Hub Uni : extracteur Brio
// @namespace    https://lika1023.github.io/hub-uni/
// @version      1.6.0
// @description  Veille Brio à chaque visite (documents, évaluations, avis) : télécharge les nouveaux fichiers par session et par cours, les envoie au Hub Uni et colore les cours.
// @match        https://www.brioeducation.ca/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_download
// @grant        GM_notification
// @grant        unsafeWindow
// @connect      api.github.com
// @connect      fichiers.brioeducation.ca
// @connect      brioeducation.ca
// @run-at       document-start
// @sandbox      JavaScript
// @downloadURL  https://lika1023.github.io/hub-uni/brio.user.js
// @updateURL    https://lika1023.github.io/hub-uni/brio.user.js
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.6.0';

  // ---------- Jeton Brio ----------
  // Brio garde sa connexion dans localStorage « auth_etat » ({token, expiration}) et appelle
  // son API (apis.brioeducation.ca) avec ce jeton. La veille réutilise la même connexion,
  // sans rien copier ailleurs. Secours : on lit l'en-tête au passage.
  let brioAuth = '';
  const authNow = () => {
    try {
      const a = JSON.parse(localStorage.getItem('auth_etat') || 'null');
      if (a?.token && (!a.expiration || Date.parse(a.expiration) > Date.now())) return 'Bearer ' + a.token;
    } catch (e) { /* format inconnu */ }
    return brioAuth;
  };
  try {
    const W = unsafeWindow, proto = W.XMLHttpRequest.prototype, orig = proto.setRequestHeader;
    proto.setRequestHeader = function (k, v) { if (/^authorization$/i.test(k) && /^Bearer /.test(v)) brioAuth = v; return orig.apply(this, arguments); };
  } catch (e) { /* la veille attendra */ }
  // ---------- Config ----------
  const CFG_KEY = 'hubuni.cfg';
  const cfg = () => Object.assign({ owner: 'Lika1023', repo: 'hub-uni-data', token: '' }, GM_getValue(CFG_KEY, {}));
  GM_registerMenuCommand('Hub Uni : configurer le jeton GitHub', () => {
    const c = cfg();
    const t = prompt('Jeton GitHub (le même que dans l\'app Hub Uni) :', c.token ? '(déjà enregistré, laisse vide pour garder)' : '');
    if (t && !t.startsWith('(')) { c.token = t.trim(); GM_setValue(CFG_KEY, c); alert('Jeton enregistré.'); }
  });

  // ---------- Parsing des dates françaises ----------
  const MOIS = { janv: 1, janvier: 1, févr: 2, fevr: 2, février: 2, mars: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, août: 8, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, déc: 12, dec: 12, décembre: 12 };
  const pad = (n) => String(n).padStart(2, '0');
  const RX_DATE = /(\d{1,2})(?:er)?\s+(janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)\.?(?:\s+(\d{4}))?(?:\s+(?:à|de)\s+(\d{1,2})\s*h\s*(\d{2})?)?/gi;

  // Retourne {due:'AAAA-MM-JJ', time:'HH:MM'} : dernière date trouvée (fin d'une plage, ou date unique)
  function parseDates(text, defYear) {
    const t = text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
    const found = [...t.matchAll(RX_DATE)].map((m) => {
      const mois = MOIS[m[2].toLowerCase().replace(/\.$/, '')] || MOIS[m[2].toLowerCase().slice(0, 4)] || MOIS[m[2].toLowerCase().slice(0, 3)];
      return { y: m[3] ? Number(m[3]) : defYear, mo: mois, d: Number(m[1]), time: m[4] ? `${pad(m[4])}:${m[5] || '00'}` : '' };
    }).filter((x) => x.mo);
    if (!found.length) return { due: '', time: '' };
    const isRange = /^\s*Du\s/i.test(t);
    const f = isRange ? found[found.length - 1] : found[0];
    return { due: `${f.y}-${pad(f.mo)}-${pad(f.d)}`, time: f.time };
  }

  function guessType(title, dateText) {
    if (/examen|intra|final|quiz|test|contr[ôo]le/i.test(title)) return 'examen';
    if (/date limite|remise/i.test(dateText)) return 'remise';
    return 'devoir';
  }

  // ---------- Infos du cours courant ----------
  function courseInfo(doc = document) {
    const h = (doc.querySelector('header')?.innerText || '').replace(/\s+/g, ' ');
    const code = (h.match(/\b([A-Z]{3}-\d{4})\b/) || [])[1] || '';
    const name = (doc.title.split(' - ')[1] || '').replace(/\s*\|\s*Brio\s*$/, '').trim();
    const sm = h.match(/(Hiver|Été|Ete|Automne)\s+20(\d{2})/i);
    const session = sm ? ({ h: 'H', é: 'E', e: 'E', a: 'A' }[sm[1][0].toLowerCase()]) + sm[2] : '';
    return { code, name, session, id: code.toLowerCase().replace('-', '') };
  }

  // ---------- Extraction d'une page Évaluations ----------
  function extract(doc = document, site = (location.pathname.match(/^\/sites\/([^/]+)/) || [])[1]) {
    const c = courseInfo(doc);
    const y = (() => { const m = (doc.querySelector('header')?.innerText || '').match(/(Hiver|Été|Ete|Automne)\s+(\d{4})/i); return m ? Number(m[2]) : new Date().getFullYear(); })();
    let cards = [...doc.querySelectorAll('.p-element-liste-evaluations')]
      .filter((card) => !site || (card.querySelector('.p-element-liste-evaluations__nom, a')?.getAttribute('href') || '').startsWith(`/sites/${site}/`));
    // Secours si Brio change ses classes : carte = bloc autour du lien qui contient « Pondération »
    if (!cards.length && site) {
      // On remonte depuis chaque lien tant que le bloc parent ne contient qu'une seule évaluation
      const sel = `a[href^="/sites/${site}/evaluations/${site}-"]`;
      const hrefOf = (x) => (x.getAttribute('href') || '').replace(/\/$/, '');
      cards = [...doc.querySelectorAll(sel)].map((a) => {
        let el = a;
        while (el.parentElement && el.parentElement !== doc.body && new Set([...el.parentElement.querySelectorAll(sel)].map(hrefOf)).size === 1) el = el.parentElement;
        return el;
      });
    }
    return cards.map((card) => {
      const a = card.querySelector('.p-element-liste-evaluations__nom') || card.querySelector('a[href*="/evaluations/"]');
      const title = (a?.innerText || '').trim();
      const href = a?.getAttribute('href') || '';
      const evalId = (href.match(/evaluations\/([^/]+)/) || [])[1] || title;
      // Le texte caché (accessibilité) contient parfois l'année complète : on le préfère
      const hidden = [...card.querySelectorAll('.p-element-liste-evaluations__dates-conteneur .m-u--visually-hidden, [class*="dates"] .m-u--visually-hidden')].map((e) => e.textContent).filter((t, k, a) => a.indexOf(t) === k).join(' ');
      const visible = card.querySelector('.p-date-evaluation__dates-effectives')?.textContent
        || ((card.innerText.split(/D[ée]roulement\s*:?/)[1] || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || '');
      const dateText = (hidden || visible).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
      const { due, time } = parseDates(dateText, y);
      const w = parseFloat((card.querySelector('.p-element-liste-evaluations__ponderation')?.textContent || (card.innerText.match(/Pond[ée]ration\s*:?\s*([\d.,]+)\s*%/) || [])[1] || '').replace(',', '.').replace(/[^\d.]/g, ''));
      return {
        id: 'brio-' + evalId,
        source: 'brio',
        type: guessType(title, visible),
        title,
        courseId: c.id || null,
        due, time,
        weight: isNaN(w) ? '' : w,
        url: href ? location.origin + href : '',
        notes: dateText,
      };
    }).filter((i, k, arr) => i.title && arr.findIndex((x) => x.id === i.id) === k);
  }

  // ---------- Page Résultats : notes obtenues + seuil de passage ----------
  const RES_CARD = '.p-element-liste-resultat-evaluations-participant';
  function extractGrades(doc = document) {
    return [...doc.querySelectorAll(RES_CARD)].map((card) => {
      const href = card.querySelector('a[href*="/evaluations/"]')?.getAttribute('href') || '';
      const evalId = (href.match(/evaluations\/([^/]+)/) || [])[1];
      const txt = [...card.querySelectorAll('[class*="__text"]')].map((e) => e.textContent.trim()).find((t) => /%/.test(t)) || '';
      const g = parseFloat(txt.replace(',', '.'));
      return evalId && !isNaN(g) ? { id: 'brio-' + evalId, grade: g } : null;
    }).filter(Boolean);
  }
  // « La note de passage du cours est D. » + ligne « D / 53,99 - 50 » du barème : seuil = 50
  function passMark(doc = document) {
    const t = (doc.querySelector('main')?.innerText || '').replace(/\u00a0/g, ' ');
    const L = (t.match(/note de passage du cours est\s+([A-E][+-]?)/i) || [])[1];
    if (!L) return null;
    const m = t.match(new RegExp('(?:^|\\n)\\s*' + L.replace('+', '\\+') + '\\s*\\n\\s*[\\d,.]+\\s*-\\s*([\\d,.]+)'));
    const v = m ? parseFloat(m[1].replace(',', '.')) : NaN;
    return isNaN(v) ? null : v;
  }
  async function waitResults() {
    for (let i = 0; i < 60; i++) {
      await sleep(250);
      const n = document.querySelectorAll(RES_CARD).length;
      if (n && /note de passage|Notes par/i.test(document.querySelector('main')?.innerText || '')) { await sleep(500); return true; }
    }
    return document.querySelectorAll(RES_CARD).length > 0;
  }

  // ---------- GitHub (même fichier que l'app) ----------
  function gh(method, body) {
    const c = cfg();
    return new Promise((res, rej) => GM_xmlhttpRequest({
      method, url: `https://api.github.com/repos/${c.owner}/${c.repo}/contents/data.json`,
      headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      data: body ? JSON.stringify(body) : undefined,
      onload: (r) => res({ status: r.status, json: () => JSON.parse(r.responseText) }),
      onerror: rej,
    }));
  }
  const toB64 = (s) => { const b = new TextEncoder().encode(s); let x = ''; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(x); };
  const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0)));

  async function loadHub() {
    const r = await gh('GET');
    if (r.status === 404) return { data: { version: 1, settings: {}, courses: [], items: [] }, sha: null };
    if (r.status !== 200) throw new Error(r.status === 401 ? 'Jeton invalide' : 'GitHub ' + r.status);
    const j = r.json();
    return { data: JSON.parse(fromB64(j.content)), sha: j.sha };
  }

  // Fusionne : met à jour titre/date/pondération depuis Brio, garde « fait », suppression et notes perso
  function applyBrio(data, found, courses) {
    let added = 0, updated = 0; const addedItems = [];
    const now = Date.now();
    const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const PALETTE = ['#8e4ec6', '#12a594', '#d6409f', '#0090ff', '#ffb224', '#978365', '#e54d2e', '#46a758', '#6e56cf', '#00a2c7'];
    for (const c of courses) {
      if (c.id && !data.courses.some((x) => x.id === c.id)) {
        const used = data.courses.map((x) => x.color);
        const color = PALETTE.find((p) => !used.includes(p)) || PALETTE[data.courses.length % PALETTE.length];
        data.courses.push({ id: c.id, code: c.code, name: c.name, prof: '', color, session: c.session || '', updatedAt: now });
      } else if (c.id) {
        const ex = data.courses.find((x) => x.id === c.id);
        if (ex && c.session && !ex.session) { ex.session = c.session; ex.updatedAt = now; updated++; }
        if (ex && c.pass != null && ex.pass == null) { ex.pass = c.pass; ex.updatedAt = now; updated++; }
      }
      if (c.pass != null) { const n = data.courses.find((x) => x.id === c.id); if (n && n.pass == null) n.pass = c.pass; }
    }
    for (const f of found) {
      const ex = data.items.find((x) => x.id === f.id);
      // Note seule (page Résultats) : on ne touche qu'à la note
      if (f.gradeOnly) { if (ex && ex.grade !== f.grade) { ex.grade = f.grade; ex.updatedAt = now; updated++; } continue; }
      // Une évaluation déjà passée arrive cochée (modifiable dans le hub)
      if (!ex) { data.items.push({ ...f, done: !!f.due && f.due < today, recur: 'none', updatedAt: now }); added++; addedItems.push(f); continue; }
      const keys = ['title', 'due', 'time', 'weight', 'url', 'courseId'].concat(f.grade != null ? ['grade'] : []);
      // Une valeur vide lue sur Brio n'efface jamais une valeur déjà connue
      const ch = keys.filter((k) => String(f[k] ?? '') !== '' && String(ex[k] ?? '') !== String(f[k]));
      if (ch.length) {
        ch.forEach((k) => (ex[k] = f[k]));
        if (!ex.notes) ex.notes = f.notes;
        ex.updatedAt = now; updated++;
      }
    }
    return { added, updated, addedItems };
  }

  // Fil « Nouveautés Brio » du hub (documents, évaluations, avis) : 200 derniers
  function applyFeed(data, feed) {
    if (!feed || !feed.length) return 0;
    data.feed = data.feed || [];
    let n = 0;
    for (const f of feed) {
      const i = data.feed.findIndex((x) => x.id === f.id);
      if (i < 0) { data.feed.push({ ...f, updatedAt: Date.now() }); n++; }
      else if (data.feed[i].deleted) { data.feed[i] = { ...f, updatedAt: Date.now() }; n++; }
    }
    data.feed.sort((a, b) => (b.at || 0) - (a.at || 0));
    data.feed = data.feed.slice(0, 200);
    return n;
  }

  async function push(found, courses, feed, edit) {
    if (!cfg().token) throw new Error('Configure le jeton (menu Tampermonkey)');
    for (let i = 0; i < 3; i++) {
      const { data, sha } = await loadHub();
      const res = applyBrio(data, found, courses);
      // Nouvelles évaluations : aussi dans le fil
      res.feed = applyFeed(data, (feed || []).concat(res.addedItems.filter((f) => !f.gradeOnly && f.type !== 'lecture').map((f) => ({ id: 'feed-' + f.id, kind: 'eval', courseId: f.courseId, title: f.title, sub: f.due ? `${f.type === 'examen' ? 'Examen' : 'À remettre'} le ${f.due}${f.time ? ' ' + f.time : ''}` : 'Nouvelle évaluation', url: f.url, at: Date.now() }))));
      if (edit) res.updated += edit(data) || 0;
      if (!res.added && !res.updated && !res.feed) return res;
      const p = await gh('PUT', { message: `Brio : ${res.added} ajout(s), ${res.updated} maj`, content: toB64(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) });
      if (p.status === 200 || p.status === 201) { GM_setValue('hubuni.courses', data.courses); return res; }
      if (p.status !== 409 && p.status !== 422) throw new Error('Écriture refusée ' + p.status);
    }
    throw new Error('Conflit, réessaie');
  }

  // ---------- Parcours de tous les cours ----------
  // Brio interdit les iframes et sa navigation interne laisse parfois l'ancienne page :
  // on charge chaque page Évaluations pour de vrai, l'une après l'autre, dans le même onglet.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const siteOf = (path) => (path.match(/^\/sites\/([^/]+)/) || [])[1];

  // Attend que les cartes du bon cours soient affichées.
  // Brio montre « pas encore d'évaluation » pendant le chargement : on ne le croit qu'après 15 s.
  const evalLinks = (site) => document.querySelectorAll(`a[href^="/sites/${site}/evaluations/${site}-"]`);
  async function waitEvaluations(site) {
    let seen = 0;
    for (let i = 0; i < 100; i++) {
      await sleep(250);
      const n = evalLinks(site).length;
      if (n && n === seen) { await sleep(600); return true; } // nombre de cartes stable
      seen = n;
      if (!n && i >= 60 && /pas encore d.évaluation/i.test(document.querySelector('main')?.innerText || '')) return true;
    }
    return evalLinks(site).length > 0;
  }

  // ---------- Tâche « synchroniser tous les cours » : visite chaque page Évaluations, une par une ----------
  // État gardé dans Tampermonkey entre les chargements de page : { queue, back, all, courses, errs, session }
  const JOB = 'hubuni.job';
  const getJob = () => GM_getValue(JOB, null);
  const setJob = (j) => GM_setValue(JOB, j);

  function startJob() {
    const sites = listSites();
    if (!sites.length) throw new Error('Aucun cours trouvé sur cette page');
    setJob({ queue: sites, total: sites.length, back: location.href, all: [], courses: [], errs: [], session: currentSession(), started: Date.now() });
    nextStep();
  }

  function nextStep() {
    const j = getJob();
    if (!j) return;
    if (j.queue.length) location.assign(`${location.origin}${j.queue[0][0]}${j.stage === 'res' ? 'resultats/' : 'evaluations/'}`);
    else location.assign(j.back);
  }

  function banner(msg) {
    let b = document.getElementById('hubuni-banner');
    if (!b) { b = document.createElement('div'); b.id = 'hubuni-banner'; document.documentElement.appendChild(b); }
    b.textContent = msg;
  }

  // Exécuté à chaque chargement de page pendant une tâche
  async function runJob() {
    const j = getJob();
    if (!j) return false;
    if (Date.now() - j.started > 10 * 60 * 1000) { setJob(null); return false; } // tâche abandonnée
    if (j.queue.length) {
      const [base, code] = j.queue[0];
      const site = siteOf(base);
      const page = j.stage === 'res' ? /\/resultats\/?$/ : /\/evaluations\/?$/;
      if (siteOf(location.pathname) !== site || !page.test(location.pathname)) {
        if (j.stage === 'res') { j.stage = ''; j.queue.shift(); j.redirected = 0; setJob(j); nextStep(); return true; }
        // Brio a redirigé ailleurs (connexion) : on retourne à la bonne page
        if (!j.redirected) { j.redirected = 1; setJob(j); nextStep(); }
        else { j.errs.push(code); j.queue.shift(); j.redirected = 0; setJob(j); nextStep(); }
        return true;
      }
      if (j.stage === 'res') {
        banner(`Hub Uni : notes ${j.total - j.queue.length + 1}/${j.total} ${code}…`);
        if (await waitResults()) {
          const grades = new Map(extractGrades().map((g) => [g.id, g.grade]));
          j.all.forEach((i) => { if (grades.has(i.id)) i.grade = grades.get(i.id); });
          j.nGrades = (j.nGrades || 0) + grades.size;
          const p = passMark(), cid = j.courses.length && j.courses[j.courses.length - 1];
          if (p != null && cid) cid.pass = p;
        }
        j.stage = ''; j.queue.shift(); j.redirected = 0; setJob(j); nextStep();
        return true;
      }
      banner(`Hub Uni : lecture ${j.total - j.queue.length + 1}/${j.total} ${code}…`);
      const ok = await waitEvaluations(site);
      const course = courseInfo();
      if (!course.code && code) { course.code = code; course.id = code.toLowerCase().replace('-', ''); }
      if (!course.session && j.session) { const m = j.session.match(/(Hiver|Été|Ete|Automne)\s+20(\d{2})/i); if (m) course.session = ({ h: 'H', é: 'E', e: 'E', a: 'A' }[m[1][0].toLowerCase()]) + m[2]; }
      const items = ok ? extract(document, site).map((i) => ({ ...i, courseId: i.courseId || course.id || null })) : [];
      if (!ok) j.errs.push(code);
      j.all.push(...items); if (course.id) j.courses.push(course);
      (j.counts = j.counts || []).push(`${code || course.code}:${items.length}`);
      j.stage = 'res'; j.redirected = 0; setJob(j);
      nextStep();
      return true;
    }
    // Retour sur la page des cours : envoi au hub
    setJob(null);
    banner('Hub Uni : envoi…');
    let msg;
    try {
      if (!j.all.length) msg = `0 évaluation trouvée dans ${j.session || 'cette session'} (${j.total} cours).`;
      else { const r = await push(j.all, j.courses); msg = `✓ ${j.total} cours · ${j.all.length} évaluations · ${j.nGrades || 0} notes · ${r.added} ajout(s), ${r.updated} maj`; }
    } catch (e) { msg = '⚠️ ' + e.message; }
    if (j.errs.length) msg += ` · non lus : ${j.errs.join(', ')}`;
    if (!j.all.length && j.counts) msg += ` [${j.counts.join(' ')}]`;
    banner(msg + ` · v${VERSION}`);
    setTimeout(() => document.getElementById('hubuni-banner')?.remove(), 12000);
    return false;
  }

  function listSites() {
    const m = new Map();
    // Tuiles de cours : <article data-id-site="…"> avec « Accéder au contenu de la formation GIN-3220 »
    document.querySelectorAll('article[data-id-site]').forEach((a) => {
      const code = (a.innerText.match(/\b([A-Z]{3}-\d{4})\b/) || [])[1] || '';
      m.set(`/sites/${a.dataset.idSite}/`, code);
    });
    // Secours : liens directs vers les sites
    document.querySelectorAll('a[href^="/sites/"]').forEach((a) => {
      const base = (a.getAttribute('href').match(/^\/sites\/[^/]+\//) || [])[0];
      if (!base || m.get(base)) return;
      const box = a.closest('article, li') || a.parentElement;
      const code = ((box?.innerText || '').match(/\b([A-Z]{3}-\d{4})\b/) || [])[1] || '';
      m.set(base, code);
    });
    return [...m.entries()];
  }

  const currentSession = () => [...document.querySelectorAll('main input')].map((i) => i.value).find((v) => /(Hiver|Été|Automne)\s+\d{4}/i.test(v)) || '';


  // ---------- UI ----------
  const css = `#hubuni-btn{position:fixed;right:18px;bottom:18px;z-index:99999;background:#3e63dd;color:#fff;border:0;border-radius:24px;padding:10px 16px;font:600 14px system-ui;box-shadow:0 4px 14px #0004;cursor:pointer}
  #hubuni-btn[disabled]{opacity:.7;cursor:wait}
  #hubuni-banner{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99999;background:#2e3a4f;color:#fff;padding:10px 18px;border-radius:12px;font:600 14px system-ui;box-shadow:0 6px 18px #0005;max-width:90vw}`;
  const st = document.createElement('style'); st.textContent = css; document.documentElement.appendChild(st);

  function button(label, onClick) {
    let b = document.getElementById('hubuni-btn');
    if (!b) { b = document.createElement('button'); b.id = 'hubuni-btn'; document.body.appendChild(b); }
    b.textContent = label; b.disabled = false; b.onclick = async () => {
      b.disabled = true;
      try { b.textContent = await onClick((m) => (b.textContent = m)); }
      catch (e) { b.textContent = '⚠️ ' + e.message; }
      setTimeout(() => { b.disabled = false; route(true); }, 4000);
    };
  }

  // Recolorage avec les couleurs du hub
  function recolor() {
    const cs = GM_getValue('hubuni.courses', []);
    if (!cs.length) return;
    const col = (code) => (cs.find((c) => c.code === code) || {}).color;
    document.querySelectorAll('a[href^="/sites/"]').forEach((a) => {
      const box = a.closest('article, li') || a.parentElement;
      const code = ((box?.innerText || '').match(/\b([A-Z]{3}-\d{4})\b/) || [])[1];
      const c = code && col(code);
      if (c && box && !box.dataset.hubuni) { box.dataset.hubuni = 1; box.style.borderLeft = `8px solid ${c}`; box.style.borderRadius = '8px'; }
    });
    const code = courseInfo().code, c = code && col(code);
    const hdr = document.querySelector('header');
    if (c && hdr) hdr.style.borderBottom = `6px solid ${c}`;
  }

  let last = '';
  function route(force) {
    const key = location.href + '|' + currentSession();
    if (!force && key === last) return;
    last = key;
    const p = location.pathname;
    if (/^\/sites\/[^/]+\/evaluations\/?$/.test(p)) {
      button('📤 Envoyer au Hub', async (say) => {
        say('Lecture…');
        await waitEvaluations(siteOf(p));
        const items = extract();
        const r = await push(items, [courseInfo()]);
        return `✓ ${items.length} évaluations · ${r.added} ajout(s), ${r.updated} maj`;
      });
    } else if (/^\/sites\/[^/]+\/resultats\/?$/.test(p)) {
      button('📤 Envoyer mes notes au Hub', async (say) => {
        say('Lecture…');
        await waitResults();
        const g = extractGrades().map((x) => ({ ...x, gradeOnly: true }));
        const c = courseInfo(); const pm = passMark(); if (pm != null) c.pass = pm;
        const r = await push(g, c.id ? [c] : []);
        return `✓ ${g.length} notes · ${r.updated} maj`;
      });
    } else if (/^\/mon-espace\//.test(p)) {
      button(`🔄 Synchroniser ${currentSession() || 'tous les cours'} · v${VERSION}`, async () => { startJob(); return 'Lecture des cours…'; });
    } else {
      document.getElementById('hubuni-btn')?.remove();
    }
  }

  // =====================================================================
  // ---------- Veille : à chaque ouverture de Brio ----------
  // Lit l'API de Brio (même connexion que la page) : cours de la session la plus récente,
  // fichiers des pages et des modules, évaluations, avis et forums.
  // Nouveau fichier → téléchargé dans Téléchargements/Brio/<session>/<cours>/<module>/
  // Nouveautés → fil « Nouveautés Brio » du hub + évaluations dans le hub + notification.
  // =====================================================================
  const API = 'https://apis.brioeducation.ca';
  const SEEN = 'hubuni.seen';          // { files:{clé:1}, notifs:{id:1}, forums:{id:1}, init:{session:1} }
  const LAST = 'hubuni.veille.last';   // horodatage de la dernière veille
  const ORG = () => cfg().org || 'ckieepp152'; // Université Laval
  const EVERY = 10 * 60 * 1000;        // pas plus d'une veille aux 10 min (rechargements)
  const veilleOn = () => GM_getValue('hubuni.veille', true);

  async function waitAuth(ms = 25000) {
    for (let t = 0; t < ms && !authNow(); t += 250) await sleep(250);
    if (!authNow()) throw new Error('Connexion Brio introuvable (ouvre une page de cours)');
  }
  async function api(path) {
    const r = await fetch(path.startsWith('http') ? path : API + path, { headers: { Authorization: authNow(), Accept: 'application/json', 'Accept-Language': 'fr-CA' }, credentials: 'omit' });
    if (!r.ok) { const e = new Error('Brio ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  const safe = (p) => p.catch(() => null);
  async function pool(list, n, fn) { const out = []; let k = 0; await Promise.all(Array.from({ length: n }, async () => { while (k < list.length) { const i = k++; out[i] = await fn(list[i], i); } })); return out; }
  const clean = (s, max = 70) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, max) || 'Sans titre';
  const sessCode = (nom) => { const m = String(nom || '').match(/(Hiver|Été|Ete|Automne)\s+20(\d{2})/i); return m ? ({ h: 'H', é: 'E', e: 'E', a: 'A' }[m[1][0].toLowerCase()]) + m[2] : ''; };

  // Cherche tous les fichiers disponibles dans une réponse « page » (listes de fichiers, contenus imbriqués)
  function filesIn(page) {
    const out = [];
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) return o.forEach(walk);
      if (Array.isArray(o.fichiers)) for (const f of o.fichiers) {
        const ref = f.refFichier;
        if (ref?.urlFichier) out.push({ key: (f.idFichierListe || '') + ':' + (ref.idFichier || ''), url: ref.urlFichier, name: ref.nomFichier || f.nomFichier || f.titre, title: f.titre || ref.nomFichier, list: o.titre || '', at: f.dateDepot || '' });
      }
      Object.values(o).forEach(walk);
    };
    walk(page?.elementsLies || {});
    return out;
  }
  const modulesIn = (page) => Object.entries(page?.elementsLies?.['sites.ListeModulesApprentissage'] || {}).map(([id]) => id);

  // Tout ce que l'on sait d'un cours : fichiers (avec dossier de module) et évaluations
  async function scanSite(site, uid, withFiles = true) {
    const info = await api(`/sites/sites/${site.id}/`);
    const g = (info.element.groupesApprenantsPrincipaux || [])[0] || {};
    const ic = g.informationCours || {};
    const course = { id: (ic.codeCours || site.code).toLowerCase().replace('-', ''), code: ic.codeCours || site.code, name: ic.nom || site.name, session: g.codeSession || sessCode(g.nomSession) || site.session };
    const start = (g.periodeFormation?.horodateDebut || '').slice(0, 10);
    const menu = await api(`/sites/menus/${info.element.idMenu}/`);
    const plan = [];
    const pages = [];
    const walk = (l) => l.forEach((e) => { if (e.idPage && !/^(EVALUATIONS|RESULTATS|POLITIQUES_ET_REGLEMENTS|BESOIN_AIDE)$/.test(e.typePage || '')) pages.push({ id: e.idPage, folder: e.typePage === 'MODULES_APPRENTISSAGE' ? '' : clean(e.titre, 40) }); walk(e.elementsMenu || []); });
    walk(menu.element.elementsMenu || []);
    const files = [];
    const read = async (pg) => {
      const p = await safe(api(`/sites/pages/${pg.id}/?inclurecontenus=true`));
      if (!p) return;
      if (withFiles) filesIn(p).forEach((f) => files.push({ ...f, folder: pg.folder }));
      for (const lid of modulesIn(p)) {
        const l = await safe(api(`/sites/listeselementlistemodulesapprentissage/${lid}/?idutilisateur=${uid}`));
        // Modules seuls ou dans des regroupements (« Semaine 1 » → séances)
        const mods = [];
        for (const x of l?.element?.elementListeModulesApprentissage || []) {
          if (x.typeElement === 'REGROUPEMENT') (x.moduleApprentissages || []).forEach((m) => mods.push({ m, group: x.titre || '' }));
          else if (x.elementsModule) mods.push({ m: x, group: '' });
        }
        await pool(mods.map((o, k) => ({ ...o, folder: `${pad(k + 1)} ${clean((o.group && !(o.m.nom || '').includes(o.group) ? o.group + ' ' : '') + (o.m.nom || ''), 50)}` })), 4, async (o) => {
          const pgs = [];
          for (const e of o.m.elementsModule || []) if (e.idPage) { const q = await safe(api(`/sites/pages/${e.idPage}/?inclurecontenus=true`)); if (q) { pgs.push({ q, id: e.idPage }); if (withFiles) filesIn(q).forEach((f) => files.push({ ...f, folder: o.folder })); } }
          const it = planItem(o, pgs, site.id, course, start);
          if (it) plan.push(it);
        });
      }
    };
    await pool(pages, 3, read);
    const ev = await safe(api(`/sites/sites/${site.id}/evaluations/?sommativesPonderation=false`));
    const evals = (ev?.elements || []).map((e) => evalItem(e, site.id, course.id));
    const uniq = new Map(files.map((f) => [f.key, f]));
    return { course, files: [...uniq.values()], evals, plan };
  }

  // ---------- Plan de la semaine : une tâche « 📖 » par séance/module daté ----------
  // Titre « Sem. 3 · <module> », date = jour de la séance, notes = quoi lire, regarder et faire.
  const ACTION = /(?:^|[^\p{L}])(lire|lisez|lecture|faire|faites|compl[ée]t|remett|remise|pr[ée]par|regard|visionn|install|r[ée]pond|r[ée]alis|exercice|quiz|devoir|[àa] faire|apporte|imprim|t[ée]l[ée]charg|soumett|d[ée]pos|r[ée]vis|travail|labo)/iu;
  // DOMParser : n'exécute rien et ne charge aucune image
  const htmlLines = (html) => new DOMParser().parseFromString(String(html || '').replace(/<(\/?)(p|li|div|br|h\d|tr)\b([^>]*)>/gi, '\n<$1$2$3>'), 'text/html').body.textContent.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 3);
  function planItem({ m, group }, pgs, site, course, start) {
    const per = (m.periodesModuleApprentissage || [])[0] || {};
    const deb = (per.horodateDebutModule || '').slice(0, 10), fin = (per.horodateFinModule || '').slice(0, 10);
    if (!deb) return null; // module sans date (documents, laboratoires…) : pas une séance
    const week = start ? Math.floor((Date.parse(deb) - Date.parse(start) + 2 * 864e5) / (7 * 864e5)) + 1 : 0;
    // « Semaine 3 » déjà donné par Sem. N : on garde le regroupement seulement s'il dit autre chose
    const g2 = /semaine\s*\d/i.test(group) ? '' : group;
    const name = (g2 && !(m.nom || '').includes(g2) ? g2 + ' · ' : '') + (m.nom || 'Séance').trim();
    const read = [], todo = [];
    let vids = 0, mins = 0;
    for (const { q } of pgs) {
      const L = q.elementsLies || {};
      for (const lf of Object.values(L['sites.ListeFichiers'] || {})) {
        let kind = htmlLines(lf.descriptionTexteRiche?.texteHtml).join(' ') || lf.titre || '';
        if (kind.length > 60) kind = lf.titre && lf.titre.length <= 60 ? lf.titre : kind.slice(0, 57) + '…';
        const names = (lf.fichiers || []).filter((f) => f.refFichier).map((f) => (f.titre || f.nomFichier || '').replace(/\.[a-z0-9]{2,4}$/i, ''));
        if (names.length) read.push(`${kind ? kind + ' : ' : ''}${names.join(', ')}`);
      }
      for (const gv of Object.values(L['sites.GalerieVideos'] || {})) { vids += (gv.videos || []).length; mins += Math.round((gv.duree || 0) / 60); }
      for (const ct of Object.values(L['sites.ContenuTexte'] || {})) htmlLines(ct.contenuTexte?.texteHtml).filter((x) => ACTION.test(x) && x.length < 220).forEach((x) => todo.includes(x) || todo.push(x));
    }
    const notes = [
      m.description ? `ℹ️ ${m.description}` : '',
      ...todo.slice(0, 6).map((x) => '✏️ ' + x),
      ...read.slice(0, 4).map((x) => '📄 ' + x),
      vids ? `🎬 ${vids} vidéo${vids > 1 ? 's' : ''}${mins ? ` (${mins} min)` : ''}` : '',
      fin && fin !== deb ? `📅 Du ${deb} au ${fin}` : '',
    ].filter(Boolean).join('\n');
    const pg = (m.elementsModule || []).find((e) => e.idPage);
    return {
      id: 'brio-mod-' + m.idModuleApprentissage, source: 'brio', type: 'lecture',
      title: `${week > 0 && week < 20 && !/^\W*semaine\s*\d/i.test(name) ? `Sem. ${week} · ` : ''}${name}`.slice(0, 140), courseId: course.id,
      due: deb, time: '', weight: '',
      url: pg ? `${location.origin}/sites/${site}/modules/${m.idModuleApprentissage}/pages/${pg.idPage}/` : `${location.origin}/sites/${site}/modules/`,
      notes,
    };
  }

  function evalItem(e, site, courseId) {
    const p = (e.parametresEvaluationGroupe || [])[0] || {};
    const iso = p.horodateRemise || p.periodeEvaluation?.horodateDebut || '';
    const fin = p.periodeEvaluation?.horodateFin || '';
    const exam = e.typePeriodeEvaluation === 'PERIODE' && /examen|intra|final|quiz|test|contr[ôo]le/i.test(e.titre);
    return {
      id: 'brio-' + e.idEvaluation, source: 'brio',
      type: exam ? 'examen' : p.horodateRemise ? 'remise' : guessType(e.titre, ''),
      title: e.titre, courseId,
      due: iso.slice(0, 10), time: iso.slice(11, 16),
      weight: e.ponderation?.valeur ?? '',
      url: `${location.origin}/sites/${site}/evaluations/${e.idEvaluation}/`,
      notes: fin ? `De ${iso.slice(11, 16)} à ${fin.slice(11, 16)}${p.lieu ? ' · ' + p.lieu : ''}` : p.horodateRemise ? `Date limite : ${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '',
    };
  }

  // Avis Brio (notes publiées, dépôts, réponses…) → texte lisible
  const NOTIF = { note_evaluation_publiee: 'Note publiée', note_finale_publiee: 'Note finale publiée', fichiers_boite_depot_crees: 'Fichier déposé', reponse_equipe_enseignante_recue: "Réponse de l'équipe enseignante", membre_equipe_ajoute: "Ajout à une équipe", autre_membre_equipe_ajoute: 'Nouveau membre dans ton équipe' };
  const notifText = (n) => { const p = n.proprietes || {}; return { title: `${NOTIF[n.type] || n.type.replace(/_/g, ' ')}${p.titre || p.titreEvaluation || p.titreBoiteDepot ? ' : ' + (p.titre || p.titreEvaluation || p.titreBoiteDepot) : ''}`, code: p.codeCours || '', site: p.site || p.titreSite || '', url: p.url || '' }; };

  // Télécharge un fichier dans Téléchargements/<chemin>. Résout true si réussi.
  function download(url, name) {
    return new Promise((res) => {
      try {
        GM_download({ url, name, saveAs: false, conflictAction: 'overwrite', onload: () => res(true), onerror: (e) => { console.warn('[Hub Uni] téléchargement refusé', name, e); res(String(e?.error || e?.details?.current || 'inconnu')); }, ontimeout: () => res('délai dépassé') });
      } catch (e) { console.warn('[Hub Uni]', e); res(String(e.message || e)); }
    });
  }

  function notifyUser(lines) {
    if (!lines.length) return;
    const text = lines.join('\n');
    try { GM_notification({ title: 'Brio : du nouveau', text, timeout: 15000 }); } catch (e) { /* bandeau seulement */ }
  }

  // Cœur commun (vrai Brio ou cours simulé) : télécharge, envoie au hub, notifie
  async function deliver({ courses, files, evals, notifs, test, edit }, say) {
    const seen = GM_getValue(SEEN, { files: {}, notifs: {}, forums: {} });
    const feed = [], perCourse = {}, failed = [];
    const nf = files.filter((f) => !seen.files[f.key]);
    let k = 0;
    for (const f of nf) {
      const c = courses.find((x) => x.id === f.courseId) || {};
      const path = ['Brio', c.session || 'Session', clean(c.code || 'Cours', 20), f.folder, clean(f.name, 90)].filter(Boolean).join('/');
      say && say(`Hub Uni : téléchargement ${++k}/${nf.length}…`);
      const ok = await download(f.url, path);
      if (ok === true) {
        seen.files[f.key] = Date.now();
        perCourse[c.code] = (perCourse[c.code] || 0) + 1;
        feed.push({ id: 'feed-f-' + f.key, kind: 'doc', courseId: c.id, title: f.title || f.name, sub: (f.folder ? f.folder + ' · ' : '') + f.name, path, at: Date.parse(f.at) || Date.now() });
      } else failed.push(`${f.name} (${ok})`);
    }
    for (const n of notifs) { if (seen.notifs[n.id]) continue; seen.notifs[n.id] = 1; if (!n.old) feed.push(n.feed); }
    GM_setValue(SEEN, seen);
    say && say('Hub Uni : envoi au hub…');
    let r = { added: 0, updated: 0, addedItems: [] }, err = '';
    // Fil pas encore envoyé (hub injoignable la dernière fois) : on le renvoie
    const pending = GM_getValue('hubuni.pending', []);
    const all = pending.concat(feed);
    if (cfg().token) { try { r = await push(evals, courses, all, edit); GM_setValue('hubuni.pending', []); } catch (e) { err = e.message; GM_setValue('hubuni.pending', all.slice(-200)); } }
    else { err = 'jeton GitHub manquant'; GM_setValue('hubuni.pending', all.slice(-200)); }
    const lines = Object.entries(perCourse).map(([code, n]) => `${n} nouveau${n > 1 ? 'x' : ''} document${n > 1 ? 's' : ''} en ${code}`);
    const nSea = r.addedItems.filter((i) => i.type === 'lecture').length;
    const ev = {}; r.addedItems.filter((i) => i.type !== 'lecture').forEach((i) => { const c = courses.find((x) => x.id === i.courseId); ev[c?.code || '?'] = (ev[c?.code || '?'] || 0) + 1; });
    Object.entries(ev).forEach(([code, n]) => lines.push(`${n} nouvelle${n > 1 ? 's' : ''} évaluation${n > 1 ? 's' : ''} en ${code}`));
    if (nSea) lines.push(`${nSea} nouvelle${nSea > 1 ? 's' : ''} séance${nSea > 1 ? 's' : ''} au plan`);
    const na = feed.filter((f) => f.kind === 'avis' || f.kind === 'forum').length;
    if (na) lines.push(`${na} nouvel${na > 1 ? 's' : ''} avis`);
    notifyUser(lines);
    let msg = lines.length ? '📥 ' + lines.join(' · ') : `✓ Brio à jour${test ? ' (test)' : ''}, rien de nouveau`;
    // Raisons Tampermonkey : not_whitelisted (extension non autorisée), not_enabled / not_permitted (mode API du navigateur), not_succeeded (réseau)
    const why = { not_whitelisted: 'extension non autorisée', not_enabled: 'téléchargements désactivés', not_permitted: 'permission refusée', not_supported: 'non pris en charge', not_succeeded: 'échec réseau' };
    if (failed.length) msg += ` · ⚠️ refusé : ${failed.slice(0, 3).map((x) => x.replace(/\(([a-z_]+)\)$/, (m, c) => `(${why[c] || c})`)).join(', ')}${failed.length > 3 ? '…' : ''}`;
    if (err) msg += ` · ⚠️ hub : ${err}`;
    return msg;
  }

  async function veille(force, say = banner, opts = {}) {
    if (!veilleOn() && !force) return;
    if (getJob()) return;
    if (!force && Date.now() - GM_getValue(LAST, 0) < EVERY) return;
    GM_setValue(LAST, Date.now());
    await waitAuth();
    say('Hub Uni : veille Brio…');
    const uid = (await api('https://identites.brioeducation.ca/auth/oauth2/userinfo/')).sub;
    const sess = (await api(`/sites/sessions?idutilisateur=${uid}&idorganisation=${ORG()}`)).elements || [];
    const code = opts.session || cfg().session || sess[0]?.codeSession;
    const noDl = !!opts.noDownload;
    const list = (await api(`/sites/sommairessitescredites?idutilisateur=${uid}&codesession=${code}&idorganisation=${ORG()}&incluresitestravail=true`)).elements || [];
    const sites = list.filter((s) => s.typeSite === 'COURS').map((s) => { const g = (s.groupeApprenantsPersonnalises || [])[0] || {}; return { id: s.idSite, code: g.codeCours || '', name: g.nomCours || s.nomSite, session: code }; });
    const courses = [], files = [], evals = [];
    let k = 0;
    await pool(sites, 2, async (s) => {
      const r = await safe(scanSite(s, uid, !noDl));
      say(`Hub Uni : veille ${++k}/${sites.length} ${s.code}…`);
      if (!r) return;
      courses.push(r.course); evals.push(...r.evals, ...r.plan);
      files.push(...r.files.map((f) => ({ ...f, key: s.id + ':' + f.key, courseId: r.course.id })));
    });
    // Avis Brio (30 derniers) et nouveautés des forums
    const seen = GM_getValue(SEEN, { files: {}, notifs: {}, forums: {} });
    const first = !seen.init?.[code];
    const byCode = (cc) => courses.find((c) => c.code === cc);
    const notifs = [];
    const n = await safe(api(`/communications/notifications?idutilisateur=${uid}&taillepage=30`));
    for (const x of n?.elements || []) {
      const t = notifText(x), c = byCode(t.code), at = Date.parse(x.horodateCreation) || Date.now();
      notifs.push({ id: x.idNotification, old: first || Date.now() - at > 14 * 864e5, feed: { id: 'feed-n-' + x.idNotification, kind: 'avis', courseId: c?.id || null, title: t.title, sub: c ? '' : t.site, url: t.url, at } });
    }
    const fo = await safe(api(`/forums/forums/-/utilisateurs/${uid}:recherchernouveautes?iduniteorganisation=${ORG()}&codesession=${code}&limite=5`));
    for (const f of fo?.elements || []) {
      const c = courses.find((x) => sites.find((s) => s.id === f.identifiantExterne)?.code === x.code);
      for (const d of f.nouveautesDiscussion || []) notifs.push({ id: 'forum-' + d.idDiscussion, old: first, feed: { id: 'feed-d-' + d.idDiscussion, kind: 'forum', courseId: c?.id || null, title: 'Forum : ' + d.titreDiscussion, sub: d.nomCanal || '', url: c ? `${location.origin}/sites/${f.identifiantExterne}/` : '', at: Date.now() } });
    }
    if (first && !noDl) { seen.init = { ...(seen.init || {}), [code]: Date.now() }; GM_setValue(SEEN, seen); }
    const nPlan = evals.filter((e) => e.type === 'lecture').length;
    let msg = await deliver({ courses, files: noDl ? [] : files, evals, notifs: noDl ? [] : notifs }, say);
    if (nPlan) msg += ` · 📖 ${nPlan} séances au plan`;
    say(`${msg} · v${VERSION}`);
    GM_setValue('hubuni.veille.msg', `${new Date().toLocaleString('fr-CA')} : ${msg}`);
    return msg;
  }

  // =====================================================================
  // ---------- Mode test : cours simulé TEST-0001 ----------
  // Chaque lancement ajoute un document, une évaluation et un avis de plus :
  // le premier lancement télécharge tout, les suivants seulement le nouveau.
  // =====================================================================
  const TEST = { id: 'test0001', code: 'TEST-0001', name: 'Cours simulé (test)' };
  const dataUrl = (txt) => 'data:text/plain;charset=utf-8,' + encodeURIComponent(txt);
  async function simulate(say = banner) {
    const n = GM_getValue('hubuni.test.run', 0) + 1;
    GM_setValue('hubuni.test.run', n);
    const day = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    const hubSess = (GM_getValue('hubuni.courses', []).map((c) => c.session).filter(Boolean).sort().pop()) || 'H27';
    const course = { ...TEST, session: hubSess };
    const files = [
      { key: 'test:plan', name: 'Plan de cours TEST-0001.txt', title: 'Plan de cours', folder: '01 Présentation du cours', txt: 'Plan de cours simulé.\nÉvaluations : Travail 1 (15 %), Examen (30 %).' },
      { key: 'test:s1', name: 'Semaine 1 - Introduction.txt', title: 'Semaine 1 : Introduction', folder: '02 Semaine 1', txt: 'Notes de la semaine 1 (simulées).' },
    ];
    for (let i = 2; i <= n; i++) files.push({ key: 'test:s' + i, name: `Semaine ${i} - Notes.txt`, title: `Semaine ${i} : notes`, folder: `${pad(i + 1)} Semaine ${i}`, txt: `Notes de la semaine ${i} (simulées, lancement ${i}).` });
    const evals = [
      { id: 'brio-test-t1', source: 'brio', type: 'remise', title: 'Travail simulé 1', courseId: TEST.id, due: day(5), time: '23:59', weight: 15, url: '', notes: 'Évaluation simulée (mode test)' },
      { id: 'brio-test-ex', source: 'brio', type: 'examen', title: 'Examen simulé', courseId: TEST.id, due: day(12), time: '09:30', weight: 30, url: '', notes: 'De 09:30 à 11:20 · local simulé' },
    ];
    for (let i = 2; i <= n; i++) evals.push({ id: 'brio-test-q' + i, source: 'brio', type: 'devoir', title: `Quiz simulé ${i}`, courseId: TEST.id, due: day(2 + i), time: '17:00', weight: 5, url: '', notes: 'Évaluation simulée (mode test)' });
    const notifs = [{ id: 'test-avis-' + n, feed: { id: 'feed-test-avis-' + n, kind: 'avis', courseId: TEST.id, title: n === 1 ? 'Avis : bienvenue dans le cours simulé' : `Avis : changement de local (simulé ${n})`, sub: 'Mode test', at: Date.now() } }];
    say(`Hub Uni : test n° ${n}…`);
    // Après « retirer le cours simulé » : on le fait revenir
    const edit = (data) => {
      const now = Date.now(); let k = 0;
      data.courses.filter((c) => c.id === TEST.id && c.deleted).forEach((c) => { c.deleted = false; c.session = hubSess; c.updatedAt = now; k++; });
      data.items.filter((i) => i.courseId === TEST.id && i.deleted && evals.some((e) => e.id === i.id)).forEach((i) => { i.deleted = false; i.done = false; i.updatedAt = now; k++; });
      return k;
    };
    const msg = await deliver({ courses: [course], files: files.map((f) => ({ ...f, url: dataUrl(f.txt), courseId: TEST.id, at: '' })), evals, notifs, test: true, edit }, say);
    say(`🧪 Test n° ${n} : ${msg}`);
    return msg;
  }
  async function clearTest() {
    const s = GM_getValue(SEEN, { files: {}, notifs: {}, forums: {} });
    Object.keys(s.files).filter((k) => k.startsWith('test:')).forEach((k) => delete s.files[k]);
    Object.keys(s.notifs).filter((k) => k.startsWith('test-')).forEach((k) => delete s.notifs[k]);
    GM_setValue(SEEN, s); GM_setValue('hubuni.test.run', 0);
    await push([], [], [], (data) => {
      const now = Date.now(); let n = 0;
      data.items.filter((i) => i.courseId === TEST.id && !i.deleted).forEach((i) => { i.deleted = true; i.updatedAt = now; n++; });
      data.courses.filter((c) => c.id === TEST.id && !c.deleted).forEach((c) => { c.deleted = true; c.updatedAt = now; n++; });
      (data.feed || []).filter((f) => f.courseId === TEST.id && !f.deleted).forEach((f) => { f.deleted = true; f.updatedAt = now; n++; });
      return n;
    });
    banner('🧹 Cours simulé retiré du hub (les fichiers téléchargés restent dans Brio/…/TEST-0001)');
  }

  const run = (fn) => async () => { try { await fn(); } catch (e) { banner('⚠️ ' + e.message); } setTimeout(() => document.getElementById('hubuni-banner')?.remove(), 15000); };
  GM_registerMenuCommand('Hub Uni : vérifier Brio maintenant', run(() => veille(true)));
  GM_registerMenuCommand('Hub Uni : 🧪 mode test (cours simulé)', run(() => simulate()));
  GM_registerMenuCommand('Hub Uni : 📖 plan des semaines d\'une autre session (sans téléchargement)', run(() => {
    const c = (prompt('Code de session (ex. A26 pour Automne 2026) :', 'A26') || '').trim().toUpperCase();
    if (!/^[AHE]\d{2}$/.test(c)) throw new Error('Code de session invalide');
    return veille(true, banner, { session: c, noDownload: true });
  }));
  GM_registerMenuCommand('Hub Uni : retirer le cours simulé', run(() => clearTest()));
  GM_registerMenuCommand('Hub Uni : veille auto (activer/désactiver)', () => { const v = !veilleOn(); GM_setValue('hubuni.veille', v); alert('Veille automatique ' + (v ? 'activée' : 'désactivée')); });
  GM_registerMenuCommand('Hub Uni : dernière veille', () => alert(GM_getValue('hubuni.veille.msg', 'Aucune veille encore.')));

  // Démarrage : poursuit une tâche en cours, sinon affiche les boutons, puis veille en arrière-plan
  const ready = () => new Promise((r) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r, { once: true }) : r()));
  (async () => {
    await ready();
    const busy = await runJob();
    if (busy) return;
    new MutationObserver(() => { route(false); recolor(); }).observe(document.documentElement, { childList: true, subtree: true });
    route(true);
    try {
      const m = await veille(false);
      if (m) setTimeout(() => document.getElementById('hubuni-banner')?.remove(), 15000);
    } catch (e) {
      if (!/Connexion Brio introuvable/.test(e.message)) banner('⚠️ Veille : ' + e.message);
      GM_setValue(LAST, 0); // on réessaiera au prochain chargement
      setTimeout(() => document.getElementById('hubuni-banner')?.remove(), 12000);
    }
  })();
})();
