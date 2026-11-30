import { createPortal } from 'react-dom';
import '../styles/groupwork.css';
import { X, Users, BookOpen } from 'lucide-react';

/** Aperçu formateur d'un travail collectif actif : ce que verra l'apprenant (lecture seule). */
export default function GroupWorkPreviewModal({ work, onClose }: { work: any; onClose: () => void }) {
    const subjects: any[] = (work?.subjects || []).filter((s: any) => s.status !== 'REJECTED');
    return createPortal(
        <div className="gw fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-surface rounded-3xl border border-glass-border shadow-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 text-text" style={{ width: 'max(80vw, min(96vw, 22rem))', maxWidth: '96vw' }} onClick={e => e.stopPropagation()}>
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-primary/10 text-primary"><Users size={22} /></div>
                        <div>
                            <h2 className="text-xl font-black break-words">{work.title}</h2>
                            <p className="text-xs font-bold text-text-muted">Groupes de {work.groupSize} apprenant{work.groupSize > 1 ? 's' : ''} au maximum · {work.participantIds?.length || 0} apprenant(s) concerné(s)</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-hover"><X size={18} /></button>
                </div>
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 text-xs font-semibold leading-relaxed">
                    Aperçu : les apprenants concernés voient ici un bouton pour choisir leurs camarades et un sujet parmi ceux qui restent{work.allowLearnerSubjects ? ', ou proposer leur propre sujet (à valider par vous)' : ''}. Le premier groupe qui choisit un sujet le garde.
                </div>
                <div>
                    <h3 className="font-black flex items-center gap-2 mb-2"><BookOpen size={16} className="text-primary" /> Sujets ({subjects.length})</h3>
                    {subjects.length === 0 ? <div className="p-4 rounded-xl border border-dashed border-glass-border text-sm font-bold text-text-muted">Aucun sujet défini.</div> : (
                        <div className="overflow-x-auto rounded-xl border-2 border-glass-border">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-primary/10 text-[11px] font-black uppercase tracking-widest text-text-muted">
                                    <tr><th className="p-3 w-1/3">Sujet</th><th className="p-3">Description</th></tr>
                                </thead>
                                <tbody>
                                    {subjects.map((s: any) => (
                                        <tr key={s.id} className="border-t border-glass-border align-top">
                                            <td className="p-3 font-black">{s.title}{s.status === 'PENDING' ? ' (proposé, en attente)' : ''}</td>
                                            <td className="p-3 font-semibold text-text-muted whitespace-pre-wrap">{s.description || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
