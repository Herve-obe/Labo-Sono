// Couleurs lues dans la page et contraste du WCAG, pour les parcours du plateau.
//
// Formules du WCAG 2.2 (définitions « relative luminance » et « contrast ratio »), les mêmes que
// dans accessibilite.spec.ts.
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Rgba extends Rgb {
  // Opacité, de 0 (transparent) à 1 (opaque).
  a: number;
}

export const THEMES = [
  { id: 'light', label: 'clair' },
  { id: 'dark', label: 'sombre' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];

// Contraste minimal d'un repère graphique avec son fond (WCAG 2.2, critère 1.4.11 ; contrat du
// lot L2, partie 9.3, point 26 : « au moins 3 pour 1 »).
export const NON_TEXT_MINIMUM = 3;

// Luminance relative d'une couleur sRGB. Chaque composante, ramenée entre 0 et 1, est linéarisée :
//   c / 12,92 si c <= 0,04045 ; sinon ((c + 0,055) / 1,055) ^ 2,4
// puis L = 0,2126 R + 0,7152 G + 0,0722 B (0 pour le noir, 1 pour le blanc).
export function relativeLuminance(color: Rgb): number {
  const linear = (component: number): number => {
    const c = component / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

// Rapport de contraste : (L claire + 0,05) / (L sombre + 0,05), de 1 à 21.
export function contrastRatio(first: Rgb, second: Rgb): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Couleur vue quand une couleur en partie transparente est posée sur un fond opaque :
// pour chaque composante, opacité × dessus + (1 - opacité) × dessous.
export function over(top: Rgba, bottom: Rgb): Rgb {
  const mix = (above: number, below: number): number => top.a * above + (1 - top.a) * below;
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

export function describeColor(color: Rgb): string {
  return `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`;
}

export async function chooseTheme(page: Page, theme: ThemeId): Promise<void> {
  await page.getByTestId('theme-select').selectOption(theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

// Traduit des couleurs CSS, quelle que soit leur écriture (rgb, hsl, color-mix, etc.), en
// composantes sRGB : le navigateur les peint sur un canevas d'un pixel, qui est relu.
export async function resolveColors(page: Page, colors: string[]): Promise<Rgba[]> {
  return page.evaluate((list) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context === null) {
      throw new Error('canevas 2D indisponible : les couleurs ne peuvent pas être lues');
    }
    return list.map((color) => {
      context.clearRect(0, 0, 1, 1);
      // Une écriture que le canevas ne comprend pas laisse la couleur précédente : on part d'une
      // couleur transparente pour que ce cas se voie.
      context.fillStyle = 'rgba(0, 0, 0, 0)';
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    });
  }, colors);
}

// Fond calculé d'un élément (propriété background-color), en composantes sRGB.
export async function backgroundOf(page: Page, element: Locator): Promise<Rgba> {
  const css = await element.evaluate((node) => getComputedStyle(node).backgroundColor);
  const [color] = await resolveColors(page, [css]);
  if (color === undefined) {
    throw new Error('couleur de fond illisible');
  }
  return color;
}

export function sameColor(first: Rgba, second: Rgba): boolean {
  return (
    first.r === second.r && first.g === second.g && first.b === second.b && first.a === second.a
  );
}

export interface Clip {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Couleur la plus fréquente d'un rectangle de l'écran, lue sur une capture : c'est le fond
// réellement affiché, toutes couches confondues. « share » est la part des pixels qui la portent.
export async function dominantColor(
  page: Page,
  clip: Clip,
): Promise<{ color: Rgb; share: number }> {
  const image = await page.screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    clip,
  });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context === null) {
      throw new Error('canevas 2D indisponible : la capture ne peut pas être relue');
    }
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const counts = new Map<number, number>();
    for (let offset = 0; offset < data.length; offset += 4) {
      const key =
        ((data[offset] ?? 0) << 16) | ((data[offset + 1] ?? 0) << 8) | (data[offset + 2] ?? 0);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let best = 0;
    let bestCount = 0;
    for (const [key, count] of counts) {
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    }
    return {
      color: { r: (best >> 16) & 255, g: (best >> 8) & 255, b: best & 255 },
      share: bestCount / (data.length / 4),
    };
  }, image.toString('base64'));
}
