export interface SubjectDraft {
    title: string;
    description: string;
}

export interface ParsedSubjects {
    subjects: SubjectDraft[];
    errors: string[];
}

export const SUBJECTS_JSON_EXAMPLE = `{
  "subjects": [
    {
      "title": "Analyse de données avec NumPy",
      "description": "Charger un jeu de données, le nettoyer et produire 3 graphiques commentés."
    },
    {
      "title": "Application web de gestion de stock",
      "description": "Concevoir une petite application (CRUD) et la documenter."
    }
  ]
}`;

export const SUBJECTS_CSV_EXAMPLE = [
    'titre;description',
    'Analyse de données avec NumPy;Charger un jeu de données, le nettoyer et produire 3 graphiques commentés.',
    'Application web de gestion de stock;"Concevoir une petite application (CRUD)\\net la documenter."',
].join('\n');

const downloadBlob = (content: BlobPart, filename: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadSubjectsTemplate = (kind: 'json' | 'csv') => {
    if (kind === 'json') downloadBlob(SUBJECTS_JSON_EXAMPLE, 'modele_sujets.json', 'application/json');
    else downloadBlob('﻿' + SUBJECTS_CSV_EXAMPLE, 'modele_sujets.csv', 'text/csv;charset=utf-8');
};

const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const normKey = (k: string) => stripAccents(String(k)).toLowerCase().replace(/[\s_\-]/g, '');
const TITLE_KEYS = ['titre', 'title', 'nom', 'name', 'sujet', 'subject', 'intitule'];
const DESC_KEYS = ['description', 'desc', 'details', 'detail', 'resume', 'contenu'];

/** Retours à la ligne saisis sous la forme « \n » dans un fichier → vrais retours à la ligne. */
const unescapeNewlines = (s: string) => s.replace(/\\n/g, '\n').trim();

const parseCsvRows = (text: string, delimiter: string): string[][] => {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"') {
                if (text[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
            } else cell += c;
        } else if (c === '"') {
            inQuotes = true;
        } else if (c === delimiter) {
            row.push(cell); cell = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); cell = '';
            if (row.some(x => x.trim() !== '')) rows.push(row);
            row = [];
        } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
};

const fromObject = (o: any): SubjectDraft | null => {
    if (!o || typeof o !== 'object') return null;
    let title = '';
    let description = '';
    for (const [k, v] of Object.entries(o)) {
        const nk = normKey(k);
        if (TITLE_KEYS.includes(nk)) title = String(v ?? '').trim();
        else if (DESC_KEYS.includes(nk)) description = String(v ?? '').trim();
    }
    return title ? { title, description } : null;
};

export const parseSubjectsFile = (filename: string, rawText: string): ParsedSubjects => {
    const text = rawText.replace(/^﻿/, '');
    const errors: string[] = [];
    const subjects: SubjectDraft[] = [];
    const isJson = /\.json$/i.test(filename) || /^\s*[\[{]/.test(text);

    if (isJson) {
        let data: any;
        try { data = JSON.parse(text); } catch (e: any) {
            return { subjects, errors: [`JSON invalide : ${e?.message || 'erreur de syntaxe'}`] };
        }
        const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.subjects) ? data.subjects : Array.isArray(data?.sujets) ? data.sujets : [];
        if (list.length === 0) return { subjects, errors: ['Aucun sujet trouvé (attendu : un tableau, ou { "subjects": [...] }).'] };
        list.forEach((o, i) => {
            const s = typeof o === 'string' ? { title: o.trim(), description: '' } : fromObject(o);
            if (s && s.title) subjects.push(s); else errors.push(`Sujet ${i + 1} : le titre est manquant.`);
        });
        return { subjects, errors };
    }

    // CSV : délimiteur détecté sur la première ligne
    const firstLine = text.split(/\r?\n/).find(l => l.trim() !== '') || '';
    const delimiter = [';', '\t', ','].map(d => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
    const rows = parseCsvRows(text, delimiter);
    if (rows.length === 0) return { subjects, errors: ['Le fichier est vide.'] };

    let start = 0;
    let titleIdx = 0;
    let descIdx = 1;
    const header = rows[0].map(normKey);
    if (header.some(h => TITLE_KEYS.includes(h))) {
        start = 1;
        titleIdx = header.findIndex(h => TITLE_KEYS.includes(h));
        const d = header.findIndex(h => DESC_KEYS.includes(h));
        descIdx = d >= 0 ? d : (titleIdx === 0 ? 1 : 0);
    }
    for (let i = start; i < rows.length; i++) {
        const title = (rows[i][titleIdx] || '').trim();
        const description = unescapeNewlines(rows[i][descIdx] || '');
        if (!title) { errors.push(`Ligne ${i + 1} : le titre est manquant.`); continue; }
        subjects.push({ title, description });
    }
    if (subjects.length === 0 && errors.length === 0) errors.push('Aucun sujet trouvé.');
    return { subjects, errors };
};
