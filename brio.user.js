// ==UserScript==
// @name         Hub Uni : extracteur Brio
// @namespace    https://lika1023.github.io/hub-uni/
// @version      1.4.1
// @description  Envoie les évaluations et les notes Brio vers le Hub Uni et colore les cours.
// @match        https://www.brioeducation.ca/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      api.github.com
// @downloadURL  https://lika1023.github.io/hub-uni/brio.user.js
// @updateURL    https://lika1023.github.io/hub-uni/brio.user.js
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.4.0';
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
    let added = 0, updated = 0;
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
      if (!ex) { data.items.push({ ...f, done: !!f.due && f.due < today, recur: 'none', updatedAt: now }); added++; continue; }
      const keys = ['title', 'due', 'time', 'weight', 'url', 'courseId'].concat(f.grade != null ? ['grade'] : []);
      // Une valeur vide lue sur Brio n'efface jamais une valeur déjà connue
      const ch = keys.filter((k) => String(f[k] ?? '') !== '' && String(ex[k] ?? '') !== String(f[k]));
      if (ch.length) {
        ch.forEach((k) => (ex[k] = f[k]));
        if (!ex.notes) ex.notes = f.notes;
        ex.updatedAt = now; updated++;
      }
    }
    return { added, updated };
  }

  async function push(found, courses) {
    if (!cfg().token) throw new Error('Configure le jeton (menu Tampermonkey)');
    for (let i = 0; i < 3; i++) {
      const { data, sha } = await loadHub();
      const res = applyBrio(data, found, courses);
      if (!res.added && !res.updated) return res;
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

  // Démarrage : poursuit une tâche en cours, sinon affiche les boutons
  (async () => {
    const busy = await runJob();
    if (busy) return;
    new MutationObserver(() => { route(false); recolor(); }).observe(document.documentElement, { childList: true, subtree: true });
    route(true);
  })();
})();
