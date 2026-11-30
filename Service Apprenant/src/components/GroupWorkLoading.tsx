import '../styles/groupwork.css';

/** Indicateur de chargement (spinner + squelettes) pour les sections qui récupèrent des données. */
export default function GroupWorkLoading({ label = 'Chargement…', rows = 3 }: { label?: string; rows?: number }) {
    return (
        <div className="gw" role="status" aria-live="polite" style={{ padding: '8px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, padding: '28px 0' }}>
                <div className="gw-spinner" />
                <span style={{ fontWeight: 800, color: 'var(--text-muted)', fontSize: 14 }}>{label}</span>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
                {Array.from({ length: rows }).map((_, i) => <div key={i} className="gw-skel" style={{ height: 64, animationDelay: `${i * 0.15}s` }} />)}
            </div>
        </div>
    );
}
