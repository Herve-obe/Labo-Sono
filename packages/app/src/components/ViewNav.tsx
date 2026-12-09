// Navigation entre les cinq vues. Le bouton de la vue affichée porte aria-current="page".
import { useAppStore } from '../store/appStore';
import { VIEWS } from '../views/views';

export function ViewNav() {
  const activeView = useAppStore((state) => state.activeView);
  const showView = useAppStore((state) => state.showView);

  return (
    <nav className="nav" aria-label="Vues">
      {VIEWS.map((view) => (
        <button
          key={view.id}
          type="button"
          data-testid={`nav-${view.id}`}
          aria-current={view.id === activeView ? 'page' : undefined}
          onClick={() => showView(view.id)}
        >
          {view.label}
        </button>
      ))}
    </nav>
  );
}
