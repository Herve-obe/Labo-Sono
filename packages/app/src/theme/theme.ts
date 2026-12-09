// Thème de l'interface : automatique (réglage du système), clair ou sombre.
//
// Le choix est mémorisé dans le navigateur. Un court script de index.html le relit avant le premier
// affichage, avec la même clé et les mêmes valeurs : toute modification ici doit y être reportée.

export const THEME_CHOICES = ['auto', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const THEME_LABELS: Record<ThemeChoice, string> = {
  auto: 'Thème auto',
  light: 'Thème clair',
  dark: 'Thème sombre',
};

const STORAGE_KEY = 'labo-sono-theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice === value);
}

// Choix mémorisé ; « auto » s'il n'y en a pas ou si le stockage est indisponible.
export function readStoredTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isThemeChoice(stored) ? stored : 'auto';
  } catch {
    return 'auto';
  }
}

// Mémorise le choix. Le thème automatique est l'absence de choix : la clé est retirée.
export function storeTheme(choice: ThemeChoice): void {
  try {
    if (choice === 'auto') {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, choice);
    }
  } catch {
    // Stockage indisponible (navigation privée, quota) : le choix vaut pour cette visite.
  }
}

// Applique le choix à la page : attribut data-theme sur <html>, retiré pour le thème automatique.
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', choice);
  }
}
