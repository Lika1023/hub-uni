/* Lecture d'un PDF de calendrier universitaire : congés et dates importantes */
'use strict';

const CAL_MOIS = { janv: 1, janvier: 1, fevr: 2, fevrier: 2, mars: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
const RX_MOIS = 'janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?';
const RX_JOUR = '(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+';
// « du 1er mars au 5 mars 2027 », « 1er au 5 mars », « 24 déc. 2026 au 3 janv. 2027 », « 11 janvier 2027 »
const RX_CAL = new RegExp(
  `(?:du\\s+)?(?:${RX_JOUR})?(\\d{1,2})(?:er)?\\s*(?:(${RX_MOIS})\\.?)?\\s*(\\d{4})?` +
  `(?:\\s*(?:au|à|-|–)\\s*(?:${RX_JOUR})?(\\d{1,2})(?:er)?\\s+(${RX_MOIS})\\.?\\s*(\\d{4})?)?`, 'gi');
const RX_CONGE = /cong[ée]|f[ée]ri[ée]|rel[âa]che|semaine de lecture|f[êe]te|p[âa]ques|action de gr[âa]ce|vacances|jour de l.an|journ[ée]e nationale|saint-jean|patriotes|fermeture|aucun cours/i;

const normMois = (m) => CAL_MOIS[(m || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.$/, '')]
  || CAL_MOIS[(m || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 4)];
const p2 = (n) => String(n).padStart(2, '0');

// Année probable d'un mois sans année : année scolaire (août à juillet) tirée du document
function yearFor(month, years) {
  if (!years.length) return new Date().getFullYear();
  const lo = Math.min(...years), hi = Math.max(...years);
  if (lo === hi) return lo;
  return month >= 8 ? lo : lo + 1;
}

// Extrait les dates d'un ensemble de lignes de texte
function parseCalendarLines(lines) {
  const all = lines.join(' ');
  const years = [...new Set((all.match(/\b20\d{2}\b/g) || []).map(Number))];
  const out = [];
  let lastLabel = '';
  for (const raw of lines) {
    const line = raw.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const found = [];
    for (const m of line.matchAll(RX_CAL)) {
      const d1 = Number(m[1]), mo1 = normMois(m[2]), d2 = m[4] ? Number(m[4]) : null, mo2 = normMois(m[5]);
      const startMo = mo1 || mo2;
      if (!startMo || d1 < 1 || d1 > 31 || (d2 && (d2 < 1 || d2 > 31))) continue;
      const y1 = m[3] ? Number(m[3]) : (m[6] && !mo1 ? Number(m[6]) : yearFor(startMo, years));
      const start = `${y1}-${p2(startMo)}-${p2(d1)}`;
      let end = '';
      if (d2 && mo2) {
        const y2 = m[6] ? Number(m[6]) : (mo2 < startMo ? y1 + 1 : y1);
        end = `${y2}-${p2(mo2)}-${p2(d2)}`;
        if (end < start) end = '';
      }
      found.push({ start, end, text: m[0] });
    }
    // Libellé = ligne sans les dates ; sinon le libellé de la ligne précédente (tableaux)
    let label = line;
    for (const f of found) label = label.replace(f.text, ' ');
    label = label.replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/gi, ' ').replace(/[\s:;,.–-]+$/g, '').replace(/^[\s:;,.–-]+/g, '').replace(/\s+(et|ou)$/i, '').replace(/\s+/g, ' ').trim();
    if (!found.length) { if (label.length > 3 && !/^\d+$/.test(label)) lastLabel = label; continue; }
    if (label.length < 3) label = lastLabel;
    for (const f of found) {
      if (!label) continue;
      out.push({ start: f.start, end: f.end, label: label.slice(0, 120), kind: RX_CONGE.test(label) ? 'conge' : 'date' });
    }
  }
  const seen = new Set();
  return out.filter((e) => { const k = e.start + e.end + e.label; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.start.localeCompare(b.start));
}

// Lit le PDF (pdf.js chargé à la demande) et regroupe le texte par ligne
async function readPdfLines(file) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push([it.transform[4], it.str]);
    }
    [...rows.keys()].sort((a, b) => b - a).forEach((y) => lines.push(rows.get(y).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' ')));
  }
  return lines;
}

if (typeof module !== 'undefined') module.exports = { parseCalendarLines };
