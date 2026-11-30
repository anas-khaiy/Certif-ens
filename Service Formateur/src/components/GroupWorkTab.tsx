import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Users, FileUp, X, Check, AlertTriangle, Eye, Pencil, Download } from 'lucide-react';
import api from '../api/api-client';
import '../styles/groupwork.css';
import GroupWorkLoading from './GroupWorkLoading';
import { parseSubjectsFile, downloadSubjectsTemplate, SUBJECTS_JSON_EXAMPLE, SUBJECTS_CSV_EXAMPLE } from '../utils/subjectImport';

interface LearnerLite { id: string; nom: string; prenom: string; email: string; }
interface SubjectRow { id?: number; title: string; description: string; origin?: string; status?: string; takenByGroupId?: number | null; }
interface Work {
    id?: number;
    title: string;
    groupSize: number;
    active: boolean;
    allowLearnerSubjects: boolean;
    participantIds: number[];
    subjects: SubjectRow[];
}

const emptyWork = (): Work => ({ title: '', groupSize: 2, active: false, allowLearnerSubjects: false, participantIds: [], subjects: [] });

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.response?.data?.error || fallback;

const Toggle = ({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) => (
    <button type="button" onClick={() => onChange(!checked)} className={`w-full p-4 rounded-xl border-2 text-left flex items-center justify-between gap-4 transition-all ${checked ? 'bg-primary/10 border-primary' : 'bg-surface-hover/30 border-glass-border hover:border-primary/30'}`}>
        <div>
            <div className={`font-black text-sm ${checked ? 'text-primary' : 'text-text'}`}>{label}</div>
            {hint && <p className="text-[11px] font-semibold text-text-muted mt-0.5">{hint}</p>}
        </div>
        <div className={`w-11 h-6 rounded-full relative shrink-0 transition-all ${checked ? 'bg-primary' : 'bg-surface-hover border border-glass-border'}`}>
            <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`} />
        </div>
    </button>
);

export default function GroupWorkTab({ courseId, learners }: { courseId: string; learners: LearnerLite[] }) {
    const [works, setWorks] = useState<Work[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<Work | null>(null);
    const [overviewId, setOverviewId] = useState<number | null>(null);
    const canUse = !!courseId && courseId !== 'new';

    const load = async () => {
        if (!canUse) return;
        setLoading(true);
        try {
            const res = await api.get(`/group-works/course/${courseId}`);
            setWorks(res.data || []);
            setError(null);
        } catch (e: any) {
            setError(errMsg(e, 'Impossible de charger les travaux collectifs.'));
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [courseId]);

    if (!canUse) {
        return <div className="p-10 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Enregistrez d'abord le cours pour créer un travail collectif.</div>;
    }

    const remove = async (w: Work) => {
        if (!w.id || !window.confirm(`Supprimer le travail « ${w.title} » ? Les groupes et la traçabilité seront supprimés.`)) return;
        try { await api.delete(`/group-works/${w.id}`); await load(); } catch (e: any) { setError(errMsg(e, 'Suppression impossible.')); }
    };

    const toggleActive = async (w: Work) => {
        try {
            await api.put(`/group-works/${w.id}`, { ...w, active: !w.active, subjects: w.subjects.filter(s => (s.origin || 'FORMATEUR') === 'FORMATEUR') });
            await load();
        } catch (e: any) { setError(errMsg(e, 'Modification impossible.')); }
    };

    if (editing) {
        return <WorkEditor courseId={courseId} initial={editing} learners={learners} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await load(); }} />;
    }
    if (overviewId !== null) {
        return <WorkOverview workId={overviewId} onClose={() => setOverviewId(null)} />;
    }

    return (
        <div className="gw space-y-5 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 className="text-xl font-black text-text flex items-center gap-2"><Users size={20} className="text-primary" /> Travail collectif</h3>
                    <p className="text-xs text-text-muted font-bold">Formez des groupes d'apprenants et attribuez un sujet à chaque groupe.</p>
                </div>
                <button onClick={() => setEditing(emptyWork())} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-black shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all">
                    <Plus size={14} /> Nouveau travail collectif
                </button>
            </div>

            {error && <div className="p-3 rounded-xl bg-error/10 text-error text-sm font-bold flex items-center gap-2"><AlertTriangle size={16} /> {error}</div>}
            {loading && <GroupWorkLoading label="Chargement des travaux collectifs…" />}

            {!loading && works.length === 0 && (
                <div className="p-10 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Aucun travail collectif pour le moment.</div>
            )}

            <div className="space-y-3">
                {works.map(w => (
                    <div key={w.id} className="p-5 rounded-2xl border border-glass-border bg-surface shadow-sm flex flex-col lg:flex-row lg:items-center gap-4">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-black text-base text-text break-words">{w.title}</h4>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${w.active ? 'bg-success/15 text-success' : 'bg-surface-hover text-text-muted border border-glass-border'}`}>{w.active ? 'Visible' : 'Invisible'}</span>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-2 text-[10px] font-black uppercase tracking-wider">
                                <span className="px-2 py-1 rounded-full bg-primary/10 text-primary">{w.groupSize} par groupe</span>
                                <span className="px-2 py-1 rounded-full bg-primary/10 text-primary">{w.participantIds.length} apprenant(s)</span>
                                <span className="px-2 py-1 rounded-full bg-primary/10 text-primary">{w.subjects.length} sujet(s)</span>
                                {w.allowLearnerSubjects && <span className="px-2 py-1 rounded-full bg-cyan-500/10 text-cyan-600">Sujets proposés par les apprenants</span>}
                            </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <button onClick={() => toggleActive(w)} className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${w.active ? 'border-success/40 text-success hover:bg-success/10' : 'border-glass-border text-text-muted hover:border-primary/40'}`}>{w.active ? 'Rendre invisible' : 'Rendre visible'}</button>
                            <button onClick={() => setOverviewId(w.id!)} className="px-3 py-2 rounded-xl text-xs font-bold bg-primary/10 text-primary hover:bg-primary/20 transition-all flex items-center gap-1.5"><Eye size={13} /> Suivi</button>
                            <button onClick={() => setEditing({ ...w, subjects: w.subjects.filter(s => (s.origin || 'FORMATEUR') === 'FORMATEUR') })} className="px-3 py-2 rounded-xl text-xs font-bold border border-glass-border hover:border-primary/40 hover:text-primary transition-all flex items-center gap-1.5"><Pencil size={13} /> Configurer</button>
                            <button onClick={() => remove(w)} className="p-2 rounded-xl text-text-muted hover:text-error hover:bg-error/10 transition-all" title="Supprimer"><Trash2 size={16} /></button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────── Éditeur ───
function WorkEditor({ courseId, initial, learners, onClose, onSaved }: { courseId: string; initial: Work; learners: LearnerLite[]; onClose: () => void; onSaved: () => void; }) {
    const [w, setW] = useState<Work>(initial);
    const [sizeText, setSizeText] = useState(String(initial.groupSize));
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [showHelp, setShowHelp] = useState(true);
    const fileRef = useRef<HTMLInputElement>(null);

    const selected = useMemo(() => new Set(w.participantIds), [w.participantIds]);
    const filtered = learners.filter(l => {
        const t = search.trim().toLowerCase();
        return !t || `${l.nom} ${l.prenom} ${l.email}`.toLowerCase().includes(t);
    });

    const setSize = (txt: string) => {
        const digits = txt.replace(/[^0-9]/g, '').slice(0, 2);
        setSizeText(digits);
        const n = parseInt(digits, 10);
        if (!isNaN(n)) setW(prev => ({ ...prev, groupSize: Math.min(10, Math.max(1, n)) }));
    };

    const toggleLearner = (id: number) => setW(prev => ({ ...prev, participantIds: prev.participantIds.includes(id) ? prev.participantIds.filter(x => x !== id) : [...prev.participantIds, id] }));

    const onFile = async (file?: File | null) => {
        if (!file) return;
        const text = await file.text();
        const res = parseSubjectsFile(file.name, text);
        if (res.subjects.length > 0) setW(prev => ({ ...prev, subjects: [...prev.subjects, ...res.subjects] }));
        setImportMsg({ ok: res.subjects.length > 0, text: `${res.subjects.length} sujet(s) importé(s)${res.errors.length ? ` · ${res.errors.length} ligne(s) ignorée(s) : ${res.errors.slice(0, 3).join(' ')}` : ''}` });
        if (fileRef.current) fileRef.current.value = '';
    };

    const save = async () => {
        const size = Math.min(10, Math.max(1, parseInt(sizeText, 10) || 0));
        if (!w.title.trim()) { setError('Le nom du travail est obligatoire.'); return; }
        if (!sizeText || size < 1) { setError("Saisissez le nombre d'apprenants par groupe (1 à 10)."); return; }
        setSaving(true);
        setError(null);
        try {
            const payload = { ...w, groupSize: size, title: w.title.trim(), subjects: w.subjects.filter(s => s.title.trim()).map(s => ({ id: s.id, title: s.title.trim(), description: s.description || '' })) };
            if (w.id) await api.put(`/group-works/${w.id}`, payload);
            else await api.post(`/group-works/course/${courseId}`, payload);
            onSaved();
        } catch (e: any) {
            setError(errMsg(e, 'Enregistrement impossible.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="gw space-y-6 animate-fade-in">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-xl font-black text-text">{w.id ? 'Configurer le travail collectif' : 'Nouveau travail collectif'}</h3>
                <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-hover" title="Fermer"><X size={18} /></button>
            </div>

            {error && <div className="p-3 rounded-xl bg-error/10 text-error text-sm font-bold flex items-center gap-2"><AlertTriangle size={16} /> {error}</div>}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                    <label className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2 block">Nom du travail</label>
                    <input className="input w-full" value={w.title} onChange={e => setW({ ...w, title: e.target.value })} placeholder="Ex. : Mini-projet de fin de module" />
                </div>
                <div>
                    <label className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2 block">Apprenants par groupe (1 à 10)</label>
                    <input className="input w-full" inputMode="numeric" value={sizeText} onChange={e => setSize(e.target.value)} onBlur={() => setSizeText(String(Math.min(10, Math.max(1, parseInt(sizeText, 10) || 1))))} placeholder="2" />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Toggle checked={w.active} onChange={v => setW({ ...w, active: v })} label={w.active ? 'Visible' : 'Invisible'} hint="Visible : le travail apparaît dans l'aperçu du cours et chez les apprenants. Invisible : il n'est affiché nulle part." />
                <Toggle checked={w.allowLearnerSubjects} onChange={v => setW({ ...w, allowLearnerSubjects: v })} label="Les apprenants peuvent proposer un sujet" hint="Un sujet proposé reste en attente jusqu'à votre validation." />
            </div>

            {/* Sujets */}
            <div className="p-5 rounded-2xl border border-glass-border bg-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-black text-text">Sujets ({w.subjects.length})</h4>
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={() => setW({ ...w, subjects: [...w.subjects, { title: '', description: '' }] })} className="px-3 py-2 rounded-xl text-xs font-black bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-1.5"><Plus size={13} /> Ajouter un sujet</button>
                        <button onClick={() => fileRef.current?.click()} className="px-3 py-2 rounded-xl text-xs font-black border border-glass-border hover:border-primary/40 hover:text-primary flex items-center gap-1.5"><FileUp size={13} /> Importer CSV / JSON</button>
                        <button onClick={() => setShowHelp(v => !v)} className="px-3 py-2 rounded-xl text-xs font-bold text-text-muted hover:text-primary">{showHelp ? 'Masquer le format des fichiers' : 'Voir le format des fichiers'}</button>
                        <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={e => onFile(e.target.files?.[0])} />
                    </div>
                </div>

                {showHelp && (
                    <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 text-xs font-semibold text-text space-y-3">
                        <p>Le fichier contient une ligne (CSV) ou un objet (JSON) par sujet, avec un <b>titre</b> et une <b>description</b>. Dans un CSV, écrivez <code>\n</code> pour un retour à la ligne, ou entourez le texte de guillemets.</p>
                        <div className="grid md:grid-cols-2 gap-3">
                            <div><div className="font-black mb-1">CSV (séparateur ; ou ,)</div><pre className="p-3 rounded-lg bg-background border border-glass-border overflow-x-auto whitespace-pre-wrap">{SUBJECTS_CSV_EXAMPLE}</pre></div>
                            <div><div className="font-black mb-1">JSON</div><pre className="p-3 rounded-lg bg-background border border-glass-border overflow-x-auto whitespace-pre-wrap">{SUBJECTS_JSON_EXAMPLE}</pre></div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => downloadSubjectsTemplate('csv')} className="px-3 py-1.5 rounded-lg border border-glass-border hover:border-primary/40 flex items-center gap-1.5"><Download size={12} /> Modèle CSV</button>
                            <button onClick={() => downloadSubjectsTemplate('json')} className="px-3 py-1.5 rounded-lg border border-glass-border hover:border-primary/40 flex items-center gap-1.5"><Download size={12} /> Modèle JSON</button>
                        </div>
                    </div>
                )}

                {importMsg && <div className={`p-3 rounded-xl text-xs font-bold ${importMsg.ok ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>{importMsg.text}</div>}

                {w.subjects.length === 0 ? (
                    <div className="p-6 rounded-xl border-2 border-dashed border-glass-border text-center text-xs font-bold text-text-muted">Aucun sujet. Ajoutez-en manuellement ou importez un fichier.</div>
                ) : (
                    <div className="space-y-3">
                        {w.subjects.map((s, i) => (
                            <div key={i} className="p-4 rounded-xl border border-glass-border bg-background grid grid-cols-1 md:grid-cols-[1fr_1.6fr_auto] gap-3 items-start">
                                <input className="input w-full" value={s.title} onChange={e => setW({ ...w, subjects: w.subjects.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} placeholder="Nom du sujet" />
                                <textarea className="input w-full min-h-[44px]" rows={2} value={s.description} onChange={e => setW({ ...w, subjects: w.subjects.map((x, j) => j === i ? { ...x, description: e.target.value } : x) })} placeholder="Description" />
                                <button onClick={() => setW({ ...w, subjects: w.subjects.filter((_, j) => j !== i) })} disabled={!!s.takenByGroupId} title={s.takenByGroupId ? 'Sujet déjà choisi par un groupe' : 'Retirer'} className="p-2 rounded-xl text-text-muted hover:text-error hover:bg-error/10 disabled:opacity-30"><Trash2 size={16} /></button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Apprenants concernés */}
            <div className="p-5 rounded-2xl border border-glass-border bg-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-black text-text">Apprenants concernés ({w.participantIds.length} / {learners.length})</h4>
                    <div className="flex items-center gap-2">
                        <input className="input py-2 text-sm w-52" placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} />
                        <button onClick={() => setW({ ...w, participantIds: Array.from(new Set([...w.participantIds, ...filtered.map(l => Number(l.id))])) })} className="px-3 py-2 rounded-xl text-xs font-black bg-primary/10 text-primary hover:bg-primary/20">Tout cocher</button>
                        <button onClick={() => setW({ ...w, participantIds: w.participantIds.filter(id => !filtered.some(l => Number(l.id) === id)) })} className="px-3 py-2 rounded-xl text-xs font-bold border border-glass-border hover:border-primary/40">Tout décocher</button>
                    </div>
                </div>
                {learners.length === 0 ? (
                    <div className="p-6 rounded-xl border-2 border-dashed border-glass-border text-center text-xs font-bold text-text-muted">Aucun apprenant inscrit à ce cours.</div>
                ) : (
                    <div className="max-h-80 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2 pr-1 custom-scrollbar">
                        {filtered.map(l => {
                            const id = Number(l.id);
                            const on = selected.has(id);
                            return (
                                <label key={l.id} className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${on ? 'border-primary bg-primary/10' : 'border-glass-border bg-background hover:border-primary/40'}`}>
                                    <input type="checkbox" className="w-4 h-4 accent-[var(--primary)]" checked={on} onChange={() => toggleLearner(id)} />
                                    <div className="min-w-0">
                                        <div className="font-black text-sm text-text truncate">{l.nom} {l.prenom}</div>
                                        <div className="text-[11px] font-semibold text-text-muted truncate">{l.email}</div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="flex items-center justify-end gap-3">
                <button onClick={onClose} className="px-5 py-3 rounded-xl text-sm font-bold border border-glass-border hover:border-primary/40">Annuler</button>
                <button onClick={save} disabled={saving} className="px-8 py-3 rounded-xl text-sm font-black bg-primary text-white shadow-lg disabled:opacity-60 flex items-center gap-2"><Check size={16} /> {saving ? 'Enregistrement…' : 'Enregistrer le travail'}</button>
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────── Suivi ───
const EVENT_LABEL: Record<string, { label: string; tone: string }> = {
    GROUP_CREATED: { label: 'Groupe formé', tone: 'bg-primary/10 text-primary' },
    INVITED: { label: 'Invitation', tone: 'bg-cyan-500/10 text-cyan-600' },
    ACCEPTED: { label: 'Accepté', tone: 'bg-success/15 text-success' },
    REFUSED: { label: 'Refus', tone: 'bg-error/15 text-error' },
    SUBJECT_CHOSEN: { label: 'Sujet choisi', tone: 'bg-primary/10 text-primary' },
    SUBJECT_PROPOSED: { label: 'Sujet proposé', tone: 'bg-orange-500/15 text-orange-600' },
    SUBJECT_APPROVED: { label: 'Sujet validé', tone: 'bg-success/15 text-success' },
    SUBJECT_REJECTED: { label: 'Sujet refusé', tone: 'bg-error/15 text-error' },
};
const MEMBER_BADGE: Record<string, string> = { ACCEPTED: 'bg-success/15 text-success', PENDING: 'bg-orange-500/15 text-orange-600', REFUSED: 'bg-error/15 text-error' };
const MEMBER_LABEL: Record<string, string> = { ACCEPTED: 'Confirmé', PENDING: 'Invitation en attente', REFUSED: 'A refusé' };

function WorkOverview({ workId, onClose }: { workId: number; onClose: () => void }) {
    const [data, setData] = useState<any>(null);
    const [tab, setTab] = useState<'groups' | 'free' | 'proposals' | 'events'>('groups');
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        try { const res = await api.get(`/group-works/${workId}/overview`); setData(res.data); setError(null); }
        catch (e: any) { setError(errMsg(e, 'Impossible de charger le suivi.')); }
    };
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [workId]);

    const review = async (id: number, approve: boolean) => {
        try { await api.post(`/group-works/subjects/${id}/${approve ? 'approve' : 'reject'}`); await load(); }
        catch (e: any) { setError(errMsg(e, 'Action impossible.')); }
    };

    const refusals = (data?.events || []).filter((e: any) => e.type === 'REFUSED' || e.type === 'SUBJECT_REJECTED').length;
    const tabBtn = (id: typeof tab, label: string, count?: number) => (
        <button onClick={() => setTab(id)} className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${tab === id ? 'bg-primary text-white shadow-lg' : 'text-text-muted hover:text-text'}`}>
            {label}{typeof count === 'number' ? ` (${count})` : ''}
        </button>
    );

    return (
        <div className="gw space-y-5 animate-fade-in">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h3 className="text-xl font-black text-text">Suivi : {data?.work?.title || '…'}</h3>
                    {data && <p className="text-xs font-bold text-text-muted">{data.groups.length} groupe(s) · {data.unassigned.length} apprenant(s) sans groupe · {data.work.subjects.length} sujet(s)</p>}
                </div>
                <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-hover" title="Fermer"><X size={18} /></button>
            </div>
            {error && <div className="p-3 rounded-xl bg-error/10 text-error text-sm font-bold">{error}</div>}
            {!data ? <GroupWorkLoading label="Chargement du suivi…" /> : (
                <>
                    <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-glass-border overflow-x-auto w-fit max-w-full">
                        {tabBtn('groups', 'Groupes & sujets', data.groups.length)}
                        {tabBtn('free', 'Sans groupe', data.unassigned.length)}
                        {tabBtn('proposals', 'Sujets proposés', data.proposals.length)}
                        {tabBtn('events', 'Traçabilité', data.events.length)}
                    </div>

                    {tab === 'groups' && (
                        data.groups.length === 0 ? <div className="p-8 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Aucun groupe formé pour le moment.</div> : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {data.groups.map((g: any) => (
                                    <div key={g.id} className="p-5 rounded-2xl border border-glass-border bg-surface shadow-sm space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="px-3 py-1 rounded-full bg-primary text-white text-xs font-black">Groupe {g.number}</span>
                                            <span className="text-[11px] font-bold text-text-muted">Créé par {g.creatorName}</span>
                                        </div>
                                        <div className="space-y-1.5">
                                            {g.members.map((m: any) => (
                                                <div key={m.apprenantId} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-background border border-glass-border">
                                                    <span className="font-bold text-sm text-text">{m.nom} {m.prenom}{m.creator ? ' ★' : ''}</span>
                                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${MEMBER_BADGE[m.status] || ''}`}>{MEMBER_LABEL[m.status] || m.status}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="p-3 rounded-xl bg-primary/5 border border-primary/15">
                                            <div className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Sujet</div>
                                            {g.subject ? (
                                                <>
                                                    <div className="font-black text-sm text-text flex items-center gap-2 flex-wrap">{g.subject.title}{g.subject.status === 'PENDING' && <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-600">En attente de validation</span>}</div>
                                                    {g.subject.description && <p className="text-xs font-semibold text-text-muted mt-1 whitespace-pre-wrap">{g.subject.description}</p>}
                                                </>
                                            ) : <div className="text-xs font-bold text-text-muted">Pas encore de sujet</div>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {tab === 'free' && (
                        data.unassigned.length === 0 ? <div className="p-8 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Tous les apprenants concernés sont dans un groupe.</div> : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {data.unassigned.map((u: any) => (
                                    <div key={u.id} className="p-3 rounded-xl border border-glass-border bg-surface"><div className="font-black text-sm text-text">{u.nom} {u.prenom}</div><div className="text-[11px] font-semibold text-text-muted">{u.email}</div></div>
                                ))}
                            </div>
                        )
                    )}

                    {tab === 'proposals' && (
                        data.proposals.length === 0 ? <div className="p-8 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Aucun sujet en attente de validation.</div> : (
                            <div className="space-y-3">
                                {data.proposals.map((p: any) => (
                                    <div key={p.id} className="p-5 rounded-2xl border border-orange-500/30 bg-surface flex flex-col md:flex-row md:items-center gap-4">
                                        <div className="flex-1 min-w-0">
                                            <div className="font-black text-text">{p.title}</div>
                                            {p.description && <p className="text-xs font-semibold text-text-muted mt-1 whitespace-pre-wrap">{p.description}</p>}
                                            <div className="text-[11px] font-bold text-text-muted mt-1">Proposé par {p.proposedByName}</div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button onClick={() => review(p.id, true)} className="px-4 py-2 rounded-xl text-xs font-black bg-success text-white flex items-center gap-1.5"><Check size={14} /> Accepter</button>
                                            <button onClick={() => review(p.id, false)} className="px-4 py-2 rounded-xl text-xs font-black bg-error text-white flex items-center gap-1.5"><X size={14} /> Refuser</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {tab === 'events' && (
                        <div className="space-y-2">
                            <p className="text-xs font-bold text-text-muted">{refusals} refus enregistré(s). Chaque action (invitation, acceptation, refus, choix de sujet) est horodatée.</p>
                            {data.events.length === 0 ? <div className="p-8 rounded-2xl border-2 border-dashed border-glass-border text-center text-sm font-bold text-text-muted">Aucune activité pour le moment.</div> : data.events.map((e: any) => {
                                const meta = EVENT_LABEL[e.type] || { label: e.type, tone: 'bg-surface-hover text-text-muted' };
                                return (
                                    <div key={e.id} className={`p-3 rounded-xl border bg-surface flex flex-col sm:flex-row sm:items-center gap-2 ${e.type === 'REFUSED' ? 'border-error/40' : 'border-glass-border'}`}>
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full w-fit ${meta.tone}`}>{meta.label}</span>
                                        <span className="flex-1 text-sm font-semibold text-text break-words">{e.message}</span>
                                        <span className="text-[11px] font-bold text-text-muted whitespace-nowrap">{e.createdAt ? new Date(e.createdAt).toLocaleString('fr-FR') : ''}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
