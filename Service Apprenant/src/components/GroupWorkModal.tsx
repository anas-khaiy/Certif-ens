import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Users, CheckCircle, AlertTriangle, BookOpen, UserPlus, Lock, Clock } from 'lucide-react';
import api from '../api/api-client';
import '../styles/groupwork.css';
import GroupWorkLoading from './GroupWorkLoading';

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.response?.data?.error || fallback;

const MEMBER_LABEL: Record<string, { text: string; cls: string }> = {
    ACCEPTED: { text: 'Confirmé', cls: 'bg-green-600 text-white' },
    PENDING: { text: 'Invitation en attente', cls: 'bg-orange-500 text-white' },
};

/** Page « Travail collectif » : choisir ses camarades et un sujet, ou répondre à une invitation. */
export default function GroupWorkModal({ workId, onClose, onChanged }: { workId: number; onClose: () => void; onChanged?: () => void }) {
    const [state, setState] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [showDetails, setShowDetails] = useState(false);

    // formulaire de création du groupe
    const [mates, setMates] = useState<number[]>([]);
    const [mateSelect, setMateSelect] = useState('');
    const [subjectId, setSubjectId] = useState('');
    const [propose, setPropose] = useState(false);
    const [pTitle, setPTitle] = useState('');
    const [pDesc, setPDesc] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await api.get(`/group-works/${workId}/state`);
            setState(res.data);
        } catch (e: any) {
            setError(errMsg(e, 'Impossible de charger ce travail collectif.'));
        }
    }, [workId]);

    useEffect(() => {
        load();
        const t = setInterval(load, 10000); // reflète les choix des autres apprenants
        return () => clearInterval(t);
    }, [load]);

    const run = async (fn: () => Promise<any>, okReload = true) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fn();
            if (res?.data) setState(res.data);
            else if (okReload) await load();
            onChanged?.();
        } catch (e: any) {
            setError(errMsg(e, 'Une erreur est survenue.'));
            await load(); // ex. sujet pris entre-temps : on rafraîchit les listes
        } finally {
            setBusy(false);
        }
    };

    const maxMates = state ? Math.max(0, (state.work.groupSize || 1) - 1) : 0;
    const available: any[] = state?.availableLearners || [];
    const selectable = available.filter(l => !mates.includes(l.id));
    const subjects: any[] = state?.availableSubjects || [];

    const submitGroup = () => {
        if (!propose && !subjectId) { setError('Choisissez un sujet.'); return; }
        if (propose && !pTitle.trim()) { setError('Saisissez le nom du sujet proposé.'); return; }
        const names = mates.map(id => { const a = available.find(x => x.id === id); return a ? `${a.prenom} ${a.nom}` : ''; }).filter(Boolean).join(', ');
        const msg = `Confirmer votre groupe${names ? ` avec : ${names}` : ' (seul)'} ?\n\nAttention : cette opération n'est possible qu'une seule fois.`;
        if (!window.confirm(msg)) return;
        run(() => api.post(`/group-works/${workId}/group`, {
            memberIds: mates,
            ...(propose ? { proposed: { title: pTitle.trim(), description: pDesc.trim() } } : { subjectId: Number(subjectId) }),
        }));
    };

    const respond = (accept: boolean) => {
        if (!accept && !window.confirm('Refuser cette invitation ? Vous pourrez ensuite former votre propre groupe.')) return;
        run(() => api.post(`/group-works/${workId}/respond`, { accept }));
    };

    // Le créateur invite d'autres apprenants quand des invités ont refusé (sans limite)
    const [inviteSel, setInviteSel] = useState<number[]>([]);
    const [inviteSelect, setInviteSelect] = useState('');
    const inviteMore = () => {
        if (inviteSel.length === 0) { setError('Choisissez au moins un apprenant.'); return; }
        run(async () => { const res = await api.post(`/group-works/${workId}/invite`, { memberIds: inviteSel }); setInviteSel([]); return res; });
    };

    const chooseSubject = () => {
        if (!propose && !subjectId) { setError('Choisissez un sujet.'); return; }
        run(() => api.post(`/group-works/${workId}/subject`, propose ? { proposed: { title: pTitle.trim(), description: pDesc.trim() } } : { subjectId: Number(subjectId) }));
    };

    const SubjectPicker = () => (
        <div className="space-y-3">
            <label className="text-xs font-black uppercase tracking-widest text-text-muted block">Sujet</label>
            {!propose && (
                <select className="input w-full" value={subjectId} onChange={e => setSubjectId(e.target.value)}>
                    <option value="">{subjects.length === 0 ? 'Aucun sujet restant' : '— Choisir un sujet —'}</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
            )}
            {!propose && subjectId && (() => { const s = subjects.find(x => String(x.id) === subjectId); return s?.description ? <p className="text-xs font-semibold text-text-muted whitespace-pre-wrap p-3 rounded-xl bg-background border border-glass-border">{s.description}</p> : null; })()}
            {state.work.allowLearnerSubjects && (
                <label className="flex items-center gap-2 text-sm font-bold text-text cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 accent-[var(--primary)]" checked={propose} onChange={e => setPropose(e.target.checked)} />
                    Je propose mon propre sujet
                </label>
            )}
            {propose && (
                <div className="space-y-2 p-4 rounded-xl border border-orange-500/30 bg-orange-500/5">
                    <input className="input w-full" placeholder="Nom du sujet" value={pTitle} onChange={e => setPTitle(e.target.value)} />
                    <textarea className="input w-full min-h-[90px]" placeholder="Description du sujet" value={pDesc} onChange={e => setPDesc(e.target.value)} />
                    <p className="text-[11px] font-bold text-orange-600 flex items-center gap-1.5"><Clock size={12} /> Ce sujet devra être validé par le formateur.</p>
                </div>
            )}
        </div>
    );

    const GroupCard = ({ g }: { g: any }) => (
        <div className="space-y-3">
            <div className="space-y-1.5">
                {g.members.map((m: any) => (
                    <div key={m.apprenantId} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-background border-2 border-glass-border">
                        <span className="font-black text-sm text-text">{m.prenom} {m.nom}{m.apprenantId === state.me.id ? ' (vous)' : ''}{m.creator ? ' ★' : ''}</span>
                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${MEMBER_LABEL[m.status]?.cls || ''}`}>{MEMBER_LABEL[m.status]?.text || m.status}</span>
                    </div>
                ))}
            </div>
            <div className="p-4 rounded-xl bg-primary/5 border-2 border-primary/20">
                <div className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Sujet</div>
                {g.subject ? (
                    <>
                        <div className="font-black text-text flex items-center gap-2 flex-wrap">{g.subject.title}
                            {g.subject.status === 'PENDING' && <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500 text-white">En attente de validation du formateur</span>}
                        </div>
                        {g.subject.description && <p className="text-xs font-semibold text-text-muted mt-1 whitespace-pre-wrap">{g.subject.description}</p>}
                    </>
                ) : <div className="text-sm font-bold text-text-muted">Aucun sujet pour le moment</div>}
            </div>
        </div>
    );

    return createPortal(
        <div className="gw fixed inset-0 z-[120] bg-background overflow-y-auto">
            <div className="mx-auto p-4 sm:p-8 space-y-6 text-text" style={{ width: showDetails ? 'max(80vw, min(96vw, 22rem))' : '100%', maxWidth: showDetails ? '96vw' : '48rem' }}>
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-primary/10 text-primary"><Users size={24} /></div>
                        <div>
                            <h2 className="text-2xl font-black leading-tight break-words">{state?.work?.title || 'Travail collectif'}</h2>
                            {state && <p className="text-xs font-bold text-text-muted">Groupes de {state.work.groupSize} apprenant{state.work.groupSize > 1 ? 's' : ''} au maximum</p>}
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-hover" title="Fermer"><X size={20} /></button>
                </div>

                {error && <div className="p-3 rounded-xl bg-error/10 border border-error/30 text-error text-sm font-bold flex items-center gap-2"><AlertTriangle size={16} className="shrink-0" /> {error}</div>}
                {!state && !error && <GroupWorkLoading label="Chargement du travail collectif…" />}

                {state && (
                    <>
                        <div className="p-4 rounded-2xl bg-surface border-2 border-glass-border flex items-center justify-between gap-3 flex-wrap">
                            <div>
                                <div className="text-[10px] font-black uppercase tracking-widest text-text-muted">Vous</div>
                                <div className="text-lg font-black">{state.me.prenom} {state.me.nom}</div>
                            </div>
                            <button onClick={() => setShowDetails(v => !v)} className="px-4 py-2 rounded-xl text-xs font-black bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-2"><BookOpen size={14} /> {showDetails ? 'Masquer les sujets' : 'Détails des sujets'}</button>
                        </div>

                        {showDetails && (
                            <div className="overflow-x-auto rounded-xl border-2 border-glass-border bg-surface">
                                {state.allSubjects.length === 0 ? <div className="p-4 text-sm font-bold text-text-muted">Aucun sujet pour le moment.</div> : (
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-primary/10 text-[11px] font-black uppercase tracking-widest text-text-muted">
                                            <tr><th className="p-3 w-1/3">Sujet</th><th className="p-3">Description</th></tr>
                                        </thead>
                                        <tbody>
                                            {state.allSubjects.map((s: any) => (
                                                <tr key={s.id} className={`border-t border-glass-border align-top ${s.taken ? 'opacity-60' : ''}`}>
                                                    <td className="p-3 font-black">{s.title}{s.taken && <span className="ml-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-surface-hover text-text-muted border border-glass-border">Déjà choisi</span>}</td>
                                                    <td className="p-3 font-semibold text-text-muted whitespace-pre-wrap">{s.description || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        )}

                        {/* Invité par un camarade */}
                        {state.status === 'INVITED' && state.myGroup && (
                            <div className="p-6 rounded-3xl bg-surface border-2 border-orange-500/50 space-y-4">
                                <h3 className="text-lg font-black flex items-center gap-2"><UserPlus size={18} className="text-orange-500" /> Vous avez été choisi(e) par {state.myGroup.creatorName}</h3>
                                <p className="text-sm font-semibold text-text-muted">Voici le groupe qui vous a invité(e). Vous pouvez l'accepter ou le refuser : en cas de refus, vous pourrez former votre propre groupe et choisir vos camarades.</p>
                                <GroupCard g={state.myGroup} />
                                <div className="flex flex-wrap gap-3">
                                    <button disabled={busy} onClick={() => respond(true)} className="px-6 py-3 rounded-xl bg-green-600 text-white font-black disabled:opacity-60">Accepter</button>
                                    <button disabled={busy} onClick={() => respond(false)} className="px-6 py-3 rounded-xl bg-red-600 text-white font-black disabled:opacity-60">Refuser</button>
                                </div>
                            </div>
                        )}

                        {/* Déjà dans un groupe */}
                        {state.status === 'IN_GROUP' && state.myGroup && (
                            <div className="p-6 rounded-3xl bg-surface border-2 border-green-600/50 space-y-4">
                                <h3 className="text-lg font-black flex items-center gap-2"><CheckCircle size={18} className="text-green-600" /> Votre groupe</h3>
                                <GroupCard g={state.myGroup} />
                                {state.needsSubject && (
                                    <div className="space-y-4 p-4 rounded-2xl border-2 border-red-600/40">
                                        <p className="text-sm font-bold text-red-600">Votre groupe n'a pas (ou plus) de sujet. Choisissez-en un.</p>
                                        <SubjectPicker />
                                        <button disabled={busy} onClick={chooseSubject} className="px-6 py-3 rounded-xl bg-primary text-white font-black disabled:opacity-60">Valider le sujet</button>
                                    </div>
                                )}
                                {state.myGroup.canInvite && (() => {
                                    const cands: any[] = (state.inviteCandidates || []).filter((l: any) => !inviteSel.includes(l.id));
                                    const left = (state.myGroup.slotsLeft || 0) - inviteSel.length;
                                    return (
                                        <div className="space-y-3 p-4 rounded-2xl border-2 border-orange-500/50">
                                            <p className="text-sm font-bold">Il reste {state.myGroup.slotsLeft} place(s) dans votre groupe (un invité a refusé ou le groupe n'est pas complet). Vous pouvez inviter d'autres apprenants, autant de fois que nécessaire.</p>
                                            <select className="input w-full" value={inviteSelect} disabled={left <= 0 || cands.length === 0}
                                                onChange={e => { const id = Number(e.target.value); if (id) setInviteSel(prev => [...prev, id]); setInviteSelect(''); }}>
                                                <option value="">{left <= 0 ? 'Nombre de places atteint' : cands.length === 0 ? 'Aucun apprenant disponible' : '— Inviter un apprenant —'}</option>
                                                {cands.map((l: any) => <option key={l.id} value={l.id}>{l.nom} {l.prenom}</option>)}
                                            </select>
                                            {inviteSel.length > 0 && (
                                                <div className="flex flex-wrap gap-2">
                                                    {inviteSel.map(id => { const a = (state.inviteCandidates || []).find((x: any) => x.id === id); return (
                                                        <span key={id} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary text-white text-xs font-black">{a ? `${a.prenom} ${a.nom}` : id}
                                                            <button onClick={() => setInviteSel(prev => prev.filter(x => x !== id))} className="hover:opacity-70"><X size={12} /></button>
                                                        </span>
                                                    ); })}
                                                </div>
                                            )}
                                            <button disabled={busy || inviteSel.length === 0} onClick={inviteMore} className="px-6 py-3 rounded-xl bg-primary text-white font-black disabled:opacity-60">Envoyer l'invitation</button>
                                        </div>
                                    );
                                })()}
                                <p className="text-xs font-bold text-text-muted flex items-center gap-1.5"><Lock size={12} /> Les membres déjà confirmés ne peuvent plus être modifiés.</p>
                            </div>
                        )}

                        {/* Libre : former son groupe (une seule fois) */}
                        {state.status === 'FREE' && !state.hasCreatedGroup && (
                            <div className="p-6 rounded-3xl bg-surface border-2 border-primary/30 space-y-6">
                                <h3 className="text-lg font-black">Former votre groupe</h3>

                                {maxMates > 0 && (
                                    <div className="space-y-3">
                                        <label className="text-xs font-black uppercase tracking-widest text-text-muted block">Camarades ({mates.length} / {maxMates})</label>
                                        <select className="input w-full" value={mateSelect} disabled={mates.length >= maxMates || selectable.length === 0}
                                            onChange={e => { const id = Number(e.target.value); if (id) setMates(prev => [...prev, id]); setMateSelect(''); }}>
                                            <option value="">{mates.length >= maxMates ? 'Nombre maximum atteint' : selectable.length === 0 ? 'Aucun apprenant disponible' : '— Ajouter un camarade —'}</option>
                                            {selectable.map(l => <option key={l.id} value={l.id}>{l.nom} {l.prenom}</option>)}
                                        </select>
                                        {mates.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {mates.map(id => { const a = available.find(x => x.id === id); return (
                                                    <span key={id} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary text-white text-xs font-black">{a ? `${a.prenom} ${a.nom}` : id}
                                                        <button onClick={() => setMates(prev => prev.filter(x => x !== id))} className="hover:opacity-70"><X size={12} /></button>
                                                    </span>
                                                ); })}
                                            </div>
                                        )}
                                        <p className="text-[11px] font-semibold text-text-muted">Seuls les apprenants sans groupe (ou qui ont refusé une invitation) sont proposés. Ils devront accepter votre invitation.</p>
                                    </div>
                                )}

                                <SubjectPicker />

                                <button disabled={busy} onClick={submitGroup} className="w-full px-6 py-4 rounded-2xl bg-primary text-white font-black text-lg shadow-lg disabled:opacity-60">Valider mon groupe</button>
                                <p className="text-[11px] font-bold text-text-muted text-center">Cette opération n'est possible qu'une seule fois. Le premier groupe qui choisit un sujet le garde.</p>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>,
        document.body
    );
}
