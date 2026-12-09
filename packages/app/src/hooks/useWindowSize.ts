// Taille de la zone d'affichage de la page, suivie pendant le redimensionnement, et contrôle de la
// résolution minimale (PRD, section 9 ; décision D-009).
import { useSyncExternalStore } from 'react';

export const MIN_WIDTH = 1280;
export const MIN_HEIGHT = 720;

export interface WindowSize {
  width: number;
  height: number;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

export function useWindowSize(): WindowSize {
  const width = useSyncExternalStore(subscribe, () => window.innerWidth);
  const height = useSyncExternalStore(subscribe, () => window.innerHeight);
  return { width, height };
}

// À 1280 × 720 exactement, l'application s'ouvre.
export function isLargeEnough(size: WindowSize): boolean {
  return size.width >= MIN_WIDTH && size.height >= MIN_HEIGHT;
}
