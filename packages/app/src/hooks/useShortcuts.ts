// Raccourcis clavier de l'application (contrat du lot L2, partie 4.4 ; PRD, section 9) :
// - 1 à 5, hors d'un champ de saisie : changer de vue ;
// - Ctrl ou Cmd + Z : annuler ; Ctrl + Maj + Z, Ctrl + Y ou Cmd + Maj + Z : rétablir.
import { useEffect } from 'react';
import { redo, undo } from '../plateau/store';
import { useAppStore } from '../store/appStore';
import { VIEWS } from '../views/views';

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
  );
}

// Rang de la vue demandée par une touche, ou -1. Sur un clavier français, la rangée des chiffres
// donne « & é " ' ( » sans Maj : la touche est alors reconnue à sa place sur le clavier.
function viewRank(event: KeyboardEvent): number {
  if (/^[1-5]$/.test(event.key)) {
    return Number(event.key) - 1;
  }
  const match = /^Digit([1-5])$/.exec(event.code);
  if (match !== null && !event.shiftKey && !/^\d$/.test(event.key)) {
    return Number(match[1]) - 1;
  }
  return -1;
}

export function useShortcuts(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.altKey) {
        return;
      }
      // Dialogue modal ouvert (choix du câble) : le reste de la page est hors d'atteinte, ses
      // raccourcis aussi.
      if (document.querySelector('dialog:modal') !== null) {
        return;
      }
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command) {
        // L'historique est celui du plateau. Un champ numérique dont la valeur tapée n'est pas
        // validée garde ces raccourcis pour lui : l'événement n'arrive pas jusqu'ici (contrat du
        // lot L2, partie 9.4, point 33 ; voir NumberField).
        if (useAppStore.getState().activeView !== 'plateau') {
          return;
        }
        if (key === 'z') {
          event.preventDefault();
          void (event.shiftKey ? redo() : undo());
        } else if (key === 'y' && event.ctrlKey && !event.shiftKey) {
          event.preventDefault();
          void redo();
        }
        return;
      }
      if (isTextField(event.target)) {
        return;
      }
      const view = VIEWS[viewRank(event)];
      if (view !== undefined) {
        event.preventDefault();
        useAppStore.getState().showView(view.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);
}
