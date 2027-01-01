// Vue Plateau (lot L2) : la palette à gauche, le plan au centre, l'inspecteur à droite, la barre
// d'outils au-dessus du plan. Tout tient dans 1280 × 720 sans défilement de la page.
import { useEffect } from 'react';
import { CableChooser } from '../plateau/CableChooser';
import { Inspector } from '../plateau/Inspector';
import { MessageStrip } from '../plateau/MessageStrip';
import { Palette } from '../plateau/Palette';
import { Plan } from '../plateau/Plan';
import { ProbePanel } from '../plateau/ProbePanel';
import {
  cancelPending,
  closeChooser,
  dismissToast,
  removeSelection,
  select,
  usePlateauStore,
} from '../plateau/store';
import { Toolbar } from '../plateau/Toolbar';
import '../plateau/plateau.css';

// Champ de saisie : les touches y corrigent le texte, elles ne touchent pas au plateau.
function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
  );
}

export function PlateauView() {
  const saveState = usePlateauStore((state) => state.saveState);

  // Échap : retire le message de refus s'il y en a un (contrat du lot L2, partie 9.3, point 19),
  // et annule le câble en cours, sinon ferme le choix du câble, sinon désélectionne (partie 4.4).
  // Suppr ou Retour arrière : retire l'objet sélectionné.
  // La touche Entrée n'est pas écoutée ici : elle agit sur l'élément qui a le focus (point 21).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const state = usePlateauStore.getState();
      if (event.key === 'Escape') {
        dismissToast();
        if (state.pending !== null) {
          cancelPending();
        } else if (state.chooser !== null) {
          closeChooser();
        } else if (state.selection !== null) {
          select(null);
        }
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !isTextField(event.target) &&
        state.chooser === null &&
        state.selection !== null
      ) {
        event.preventDefault();
        void removeSelection().then(() => {
          // L'objet retiré avait peut-être le focus : il revient au plan, la touche Tab reprend
          // de là.
          if (document.activeElement === document.body) {
            const plan = document.querySelector<SVGElement>('[data-testid="plan"]');
            plan?.focus();
          }
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <section className="plateau-view" data-testid="view-plateau" aria-labelledby="plateau-title">
      <h1 id="plateau-title" className="sr-only">
        Plateau
      </h1>
      <div className="plateau" data-testid="plateau" data-save={saveState}>
        <Palette />
        <Toolbar />
        <div className="plan-area">
          <Plan />
          <CableChooser />
        </div>
        <MessageStrip />
        <div className="side">
          <Inspector />
          <ProbePanel />
        </div>
      </div>
    </section>
  );
}
