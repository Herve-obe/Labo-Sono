// État de l'interface (Zustand) : vue affichée, thème, liaison avec le moteur, disponibilité hors
// ligne. L'état calculé par le moteur n'est jamais écrit ici par l'interface : elle range seulement
// ce que le moteur lui répond.
import { create } from 'zustand';
import { applyTheme, readStoredTheme, storeTheme } from '../theme/theme';
import type { ThemeChoice } from '../theme/theme';
import { DEFAULT_VIEW } from '../views/views';
import type { ViewId } from '../views/views';

// Liaison avec le moteur : en démarrage, prêt (avec la version annoncée par le moteur) ou en erreur.
export type EngineStatus =
  | { state: 'starting' }
  | { state: 'ready'; engineVersion: string }
  | { state: 'error'; message: string };

// Disponibilité hors ligne : en préparation, prête, impossible dans ce navigateur, ou indisponible
// parce que le service worker n'a pas pu s'installer. « local » : version locale en un seul
// fichier, sans service worker, qui fonctionne sans Internet par nature (contrat du lot L1).
export type OfflineState = 'pending' | 'ready' | 'unsupported' | 'error' | 'local';

// Mise à jour de la PWA (contrat du lot L2, partie 4.1) : aucune, ou prête et proposée. Une
// mise à jour remise à plus tard est proposée de nouveau à la prochaine ouverture.
export type UpdateState = 'none' | 'available';

// Fonction qui applique la mise à jour proposée (donnée par src/pwa/offline.ts). Elle n'est pas
// un état affiché : elle reste hors du magasin.
let applyOfferedUpdate: (() => void) | null = null;

interface AppState {
  activeView: ViewId;
  theme: ThemeChoice;
  engine: EngineStatus;
  offline: OfflineState;
  update: UpdateState;
  showView: (view: ViewId) => void;
  chooseTheme: (theme: ThemeChoice) => void;
  setEngineStatus: (engine: EngineStatus) => void;
  setOfflineState: (offline: OfflineState) => void;
  // Une nouvelle version est prête : « apply » la met en service et recharge la page.
  offerUpdate: (apply: () => void) => void;
  // « Mettre à jour maintenant » : seul geste qui recharge la page.
  applyUpdate: () => void;
  // « Plus tard » : le bandeau se ferme, rien n'est rechargé.
  dismissUpdate: () => void;
}

export const useAppStore = create<AppState>()((set) => ({
  activeView: DEFAULT_VIEW,
  theme: readStoredTheme(),
  engine: { state: 'starting' },
  offline: 'pending',
  update: 'none',
  showView: (activeView) => set({ activeView }),
  chooseTheme: (theme) => {
    applyTheme(theme);
    storeTheme(theme);
    set({ theme });
  },
  setEngineStatus: (engine) => set({ engine }),
  setOfflineState: (offline) => set({ offline }),
  offerUpdate: (apply) => {
    applyOfferedUpdate = apply;
    set({ update: 'available' });
  },
  applyUpdate: () => {
    applyOfferedUpdate?.();
  },
  dismissUpdate: () => set({ update: 'none' }),
}));
