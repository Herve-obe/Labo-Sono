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
  confirmChooser,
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
  // Échap : annule le câble en cours, sinon ferme le choix du câble, sinon désélectionne.
  // Suppr ou Retour arrière : retire l'objet sélectionné (contrat du lot L2, partie 4.4).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const state = usePlateauStore.getState();
      // Choix du câble ouvert : Entrée le valide, où que soit le focus, sauf sur « Annuler ».
      if (event.key === 'Enter' && state.chooser !== null) {
        const onCancel =
          event.target instanceof Element &&
          event.target.closest('[data-testid="cable-cancel"]') !== null;
        if (!onCancel) {
          event.preventDefault();
          event.stopPropagation();
          void confirmChooser();
        }
        return;
      }
      if (event.key === 'Escape') {
        if (state.pending !== null) {
          cancelPending();
        } else if (state.chooser !== null) {
          closeChooser();
        } else if (state.selection !== null) {
          select(null);
        } else {
          dismissToast();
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
    // En phase de capture : Entrée ne doit pas aussi agir sur l'élément qui a le focus.
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  return (
    <section className="plateau-view" data-testid="view-plateau" aria-labelledby="plateau-title">
      <h1 id="plateau-title" className="sr-only">
        Plateau
      </h1>
      <div className="plateau" data-testid="plateau">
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
