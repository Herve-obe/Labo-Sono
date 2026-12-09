// Marque de l'application, dans la barre haute.
export function Brand() {
  return (
    <div className="brand" data-testid="app-title">
      <span className="brand-name">Labo Sono</span>
      <span className="brand-sub">simulateur de sonorisation</span>
    </div>
  );
}
