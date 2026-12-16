// Vue Plateau : vide jusqu'au lot L2. D'ici là, elle ouvre le banc d'essai provisoire du moteur
// (D-025), qui remplace son contenu sans être une fenêtre modale.
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ViewPlaceholder } from '../components/ViewPlaceholder';

// Le banc et les données de ses 50 cas ne sont chargés qu'à son ouverture.
const EngineBench = lazy(async () => {
  const module = await import('../bench/EngineBench');
  return { default: module.EngineBench };
});

export function PlateauView() {
  const [benchOpen, setBenchOpen] = useState(false);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  // Vrai entre la fermeture du banc et le retour du focus sur le bouton qui l'avait ouvert.
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!benchOpen && restoreFocus.current) {
      restoreFocus.current = false;
      openButtonRef.current?.focus();
    }
  }, [benchOpen]);

  if (benchOpen) {
    return (
      <section className="view" data-testid="view-plateau">
        <Suspense fallback={<p className="lead">Ouverture du banc d&apos;essai en cours.</p>}>
          <EngineBench
            onClose={() => {
              restoreFocus.current = true;
              setBenchOpen(false);
            }}
          />
        </Suspense>
      </section>
    );
  }

  return (
    <ViewPlaceholder
      id="plateau"
      title="Plateau"
      actions={
        <button
          ref={openButtonRef}
          type="button"
          className="button"
          data-testid="bench-open"
          onClick={() => setBenchOpen(true)}
        >
          Banc d&apos;essai du moteur (provisoire)
        </button>
      }
    >
      Le plateau arrive au lot L2 : tu y placeras les appareils et tu les câbleras à la souris.
    </ViewPlaceholder>
  );
}
