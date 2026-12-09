// Accessibilité visuelle de la barre haute et de la barre d'état, dans les deux thèmes
// (réserves R3 et R4 de la relecture du lot L0 ; PRD, section 9 : information jamais portée par la
// seule couleur ; WCAG 2.2, critères 1.4.1, 1.4.3 et 1.4.11).
//
//  - R3 : la vue affichée est signalée dans la navigation par un repère de forme, pas seulement par
//    une différence de couleur de fond.
//  - R4 : le contour de focus contraste d'au moins 3:1 avec les fonds voisins ; le texte de la barre
//    d'état contraste d'au moins 4,5:1 avec son fond, quel que soit l'état affiché.
//
// Les contrastes sont calculés ici, avec la formule du WCAG, à partir des styles calculés par le
// navigateur : le résultat ne dépend pas de la façon dont les couleurs sont écrites dans les styles.
import { expect, test } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';

// Couleur opaque, composantes de 0 à 255.
interface Rgb {
  r: number;
  g: number;
  b: number;
}

// Couleur avec son opacité, de 0 (transparente) à 1 (opaque).
interface Rgba extends Rgb {
  a: number;
}

interface ShadowProbe {
  color: Rgba;
  inset: boolean;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
}

interface PseudoElementProbe {
  name: '::before' | '::after';
  width: number;
  height: number;
  background: Rgba;
}

// Ce que le test relève sur un élément de la page (styles calculés).
interface ElementProbe {
  ariaCurrent: string | null;
  // Vrai si l'élément a le focus et que le navigateur le montre (focus posé au clavier).
  focusVisible: boolean;
  // Couleur du texte.
  color: Rgba;
  // Couleurs de fond empilées, de l'élément lui-même (rang 0) jusqu'à la racine du document.
  backgrounds: Rgba[];
  outline: { style: string; width: number; color: Rgba };
  boxShadows: ShadowProbe[];
  // Couleur du soulignement, s'il y en a un.
  underline: Rgba | null;
  // Bordure inférieure, si elle est tracée.
  borderBottom: { width: number; color: Rgba } | null;
  // Pseudo-éléments ::before et ::after qui occupent une surface.
  pseudoElements: PseudoElementProbe[];
}

// Seuils du WCAG 2.2.
const NON_TEXT_MINIMUM = 3; // critère 1.4.11 : composants d'interface et repères d'état
const TEXT_MINIMUM = 4.5; // critère 1.4.3 : texte de taille courante

const VIEW_IDS = ['plateau', 'console', 'racks', 'exercices', 'memo'] as const;

const THEMES = [
  { id: 'light', label: 'clair' },
  { id: 'dark', label: 'sombre' },
] as const;
type ThemeId = (typeof THEMES)[number]['id'];

// Nom du script du service worker, à la racine du dossier de déploiement (voir pwa.spec.ts).
const SERVICE_WORKER_FILE = 'sw.js';

// ---------------------------------------------------------------------------------------------
// Calcul du contraste (WCAG 2.2, définitions « relative luminance » et « contrast ratio »)
// ---------------------------------------------------------------------------------------------

// Luminance relative d'une couleur sRGB. Chaque composante, ramenée entre 0 et 1, est linéarisée :
//   c / 12,92 si c <= 0,04045 ; sinon ((c + 0,055) / 1,055) ^ 2,4
// puis L = 0,2126 R + 0,7152 G + 0,0722 B (0 pour le noir, 1 pour le blanc).
function relativeLuminance(color: Rgb): number {
  const linear = (component: number): number => {
    const c = component / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

// Rapport de contraste : (L claire + 0,05) / (L sombre + 0,05), de 1 (couleurs identiques) à 21
// (noir sur blanc).
function contrastRatio(first: Rgb, second: Rgb): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Couleur vue quand une couleur en partie transparente est posée sur un fond opaque :
// pour chaque composante, opacité × dessus + (1 - opacité) × dessous.
function over(top: Rgba, bottom: Rgb): Rgb {
  const mix = (above: number, below: number): number => top.a * above + (1 - top.a) * below;
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

// Fond réellement vu derrière une pile de fonds, donnée du plus proche au plus lointain.
// Sous le dernier, la page blanche du navigateur.
function flatten(layers: Rgba[]): Rgb {
  let seen: Rgb = { r: 255, g: 255, b: 255 };
  for (const layer of [...layers].reverse()) {
    seen = over(layer, seen);
  }
  return seen;
}

// Contraste d'un tracé (contour, filet, texte) avec le fond sur lequel il est posé.
function inkContrast(ink: Rgba, surface: Rgb): number {
  return contrastRatio(over(ink, surface), surface);
}

// ---------------------------------------------------------------------------------------------
// Relevé des styles calculés, exécuté dans la page
// ---------------------------------------------------------------------------------------------

// Cette fonction est envoyée telle quelle au navigateur : elle ne peut rien utiliser de ce fichier.
function probeElement(element: Element): ElementProbe {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) {
    throw new Error('canvas 2D indisponible : les couleurs ne peuvent pas être lues');
  }

  // Convertit une couleur CSS calculée en composantes. L'écriture courante rgb() ou rgba() est lue
  // directement ; toute autre écriture (color(), oklch(), etc.) est peinte sur un canevas d'un
  // pixel, puis relue.
  const toRgba = (cssColor: string): Rgba => {
    const match =
      /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(cssColor);
    if (match !== null) {
      return {
        r: Number(match[1]),
        g: Number(match[2]),
        b: Number(match[3]),
        a: match[4] === undefined ? 1 : Number(match[4]),
      };
    }
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = cssColor;
    context.fillRect(0, 0, 1, 1);
    const pixel = context.getImageData(0, 0, 1, 1).data;
    return { r: pixel[0] ?? 0, g: pixel[1] ?? 0, b: pixel[2] ?? 0, a: (pixel[3] ?? 0) / 255 };
  };

  // Découpe une valeur CSS sur un séparateur, sans couper à l'intérieur des parenthèses.
  const splitOutsideParentheses = (value: string, separator: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let current = '';
    for (const char of value) {
      if (char === '(') {
        depth += 1;
      } else if (char === ')') {
        depth -= 1;
      }
      if (char === separator && depth === 0) {
        parts.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    parts.push(current);
    return parts.map((part) => part.trim()).filter((part) => part !== '');
  };

  const style = getComputedStyle(element);

  const backgrounds: Rgba[] = [];
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    const nodeStyle = getComputedStyle(node);
    if (nodeStyle.backgroundImage !== 'none') {
      throw new Error(
        `fond en image ou en dégradé sur <${node.tagName.toLowerCase()}> : le contraste ne se calcule que sur une couleur unie`,
      );
    }
    backgrounds.push(toRgba(nodeStyle.backgroundColor));
  }

  // Valeur calculée de box-shadow : une ou plusieurs ombres séparées par des virgules, chacune
  // faite d'une couleur, de deux à quatre longueurs en pixels (décalage horizontal, décalage
  // vertical, flou, étalement) et du mot « inset » pour une ombre intérieure.
  const isLength = (token: string): boolean => /^-?[\d.]+px$/.test(token);
  const boxShadows: ShadowProbe[] =
    style.boxShadow === 'none'
      ? []
      : splitOutsideParentheses(style.boxShadow, ',').map((shadow) => {
          const tokens = splitOutsideParentheses(shadow, ' ');
          const lengths = tokens.filter(isLength).map((token) => Number.parseFloat(token));
          const colorTokens = tokens.filter((token) => token !== 'inset' && !isLength(token));
          return {
            color: toRgba(colorTokens.length > 0 ? colorTokens.join(' ') : style.color),
            inset: tokens.includes('inset'),
            offsetX: lengths[0] ?? 0,
            offsetY: lengths[1] ?? 0,
            blur: lengths[2] ?? 0,
            spread: lengths[3] ?? 0,
          };
        });

  const borderBottomWidth = Number.parseFloat(style.borderBottomWidth);
  const hasBorderBottom =
    style.borderBottomStyle !== 'none' &&
    style.borderBottomStyle !== 'hidden' &&
    borderBottomWidth > 0;

  const pseudoElements: PseudoElementProbe[] = [];
  for (const name of ['::before', '::after'] as const) {
    const pseudoStyle = getComputedStyle(element, name);
    const exists =
      pseudoStyle.content !== 'none' &&
      pseudoStyle.content !== 'normal' &&
      pseudoStyle.display !== 'none' &&
      pseudoStyle.visibility !== 'hidden';
    // Une taille « auto » (pseudo-élément en ligne, sans dimension propre) est lue comme nulle.
    const width = Number.parseFloat(pseudoStyle.width);
    const height = Number.parseFloat(pseudoStyle.height);
    if (exists && width > 0 && height > 0) {
      const background = toRgba(pseudoStyle.backgroundColor);
      const opacity = Number.parseFloat(pseudoStyle.opacity);
      pseudoElements.push({
        name,
        width,
        height,
        background: { ...background, a: background.a * (Number.isNaN(opacity) ? 1 : opacity) },
      });
    }
  }

  return {
    ariaCurrent: element.getAttribute('aria-current'),
    focusVisible: element.matches(':focus-visible'),
    color: toRgba(style.color),
    backgrounds,
    outline: {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
      color: toRgba(style.outlineColor),
    },
    boxShadows,
    underline: style.textDecorationLine.includes('underline')
      ? toRgba(style.textDecorationColor)
      : null,
    borderBottom: hasBorderBottom
      ? { width: borderBottomWidth, color: toRgba(style.borderBottomColor) }
      : null,
    pseudoElements,
  };
}

// ---------------------------------------------------------------------------------------------
// Aides de parcours
// ---------------------------------------------------------------------------------------------

function requireBaseURL(baseURL: string | undefined): string {
  if (baseURL === undefined) {
    throw new Error('baseURL doit être définie dans playwright.config.ts');
  }
  return baseURL;
}

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

async function chooseTheme(page: Page, theme: ThemeId): Promise<void> {
  await page.getByTestId('theme-select').selectOption(theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function focusedTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
}

// Avance au clavier jusqu'à l'élément voulu, sans jamais utiliser la souris.
async function tabTo(page: Page, testId: string): Promise<void> {
  const maxPresses = 30;
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press('Tab');
    if ((await focusedTestId(page)) === testId) {
      return;
    }
  }
  throw new Error(`« ${testId} » n'a pas reçu le focus après ${maxPresses} appuis sur Tab`);
}

// Adresses des scripts de Worker lancés par la page, une fois le moteur prêt.
async function engineWorkerUrls(page: Page): Promise<string[]> {
  await openApp(page);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  return page.workers().map((worker) => worker.url());
}

// Contexte neuf, sans service worker : les requêtes de la page passent toutes par le réseau,
// ce qui permet de retenir ou de faire échouer le chargement du Worker du moteur.
async function newContextWithoutServiceWorker(
  browser: Browser,
  baseURL: string,
  viewport: { width: number; height: number } | null,
): Promise<BrowserContext> {
  return browser.newContext({ baseURL, viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
}

// ---------------------------------------------------------------------------------------------
// R3 : repère de la vue affichée
// ---------------------------------------------------------------------------------------------

// Repères de forme reconnus sur un bouton de navigation. Un repère compte s'il est tracé sur le
// bouton lui-même, s'il a une étendue, et si sa couleur contraste d'au moins 3:1 (critère 1.4.11)
// avec le fond du bouton et avec le fond de la barre de navigation qui l'entoure :
//  - « box-shadow » : un filet net, c'est-à-dire une ombre sans flou, décalée ou étalée. Une ombre
//    floue est un dégradé de luminosité, pas une forme : elle ne compte pas ;
//  - « underline » : un soulignement du libellé (text-decoration-line) ;
//  - « border-bottom » : une bordure inférieure d'épaisseur non nulle ;
//  - « ::before » ou « ::after » : un pseudo-élément de largeur et de hauteur non nulles, peint
//    d'une couleur de fond unie.
// Un tracé transparent ou presque (bordure transparente qui réserve la place, ombre légère) a un
// contraste voisin de 1 : il ne compte pas, ni sur le bouton actif, ni sur les autres.
function shapeMarkers(probe: ElementProbe): string[] {
  const surfaces = [flatten(probe.backgrounds), flatten(probe.backgrounds.slice(1))];
  const stands = (ink: Rgba): boolean =>
    surfaces.every((surface) => inkContrast(ink, surface) >= NON_TEXT_MINIMUM);

  const markers: string[] = [];
  const crispShadow = probe.boxShadows.some(
    (shadow) =>
      shadow.blur === 0 &&
      (shadow.offsetX !== 0 || shadow.offsetY !== 0 || shadow.spread > 0) &&
      stands(shadow.color),
  );
  if (crispShadow) {
    markers.push('box-shadow');
  }
  if (probe.underline !== null && stands(probe.underline)) {
    markers.push('underline');
  }
  if (probe.borderBottom !== null && stands(probe.borderBottom.color)) {
    markers.push('border-bottom');
  }
  for (const pseudo of probe.pseudoElements) {
    if (stands(pseudo.background)) {
      markers.push(pseudo.name);
    }
  }
  return markers;
}

const SHOWN_AND_MARKED = 'vue affichée (aria-current="page"), avec repère de forme';
const OTHER_AND_PLAIN = 'autre vue, sans repère de forme';

// État de chaque bouton de navigation, en clair, pour que l'écart se lise dans le rapport de test.
async function navigationSummary(page: Page): Promise<Record<string, string>> {
  const summary: Record<string, string> = {};
  for (const id of VIEW_IDS) {
    const probe = await page.getByTestId(`nav-${id}`).evaluate(probeElement);
    const shown = probe.ariaCurrent === 'page' ? 'vue affichée (aria-current="page")' : 'autre vue';
    const marked = shapeMarkers(probe).length > 0 ? 'avec' : 'sans';
    summary[id] = `${shown}, ${marked} repère de forme`;
  }
  return summary;
}

// ---------------------------------------------------------------------------------------------
// R4 : contour de focus et texte de la barre d'état
// ---------------------------------------------------------------------------------------------

// Défauts du contour de focus d'un élément, en clair ; liste vide si tout va bien.
// Le contour est celui de la propriété CSS outline. Il doit contraster d'au moins 3:1 avec le fond
// de la page et avec le fond situé derrière l'élément (la barre de navigation pour ses boutons).
function focusRingDefects(probe: ElementProbe, surfaces: { name: string; color: Rgb }[]): string[] {
  if (!probe.focusVisible) {
    return ["l'élément n'a pas le focus visible au clavier (:focus-visible)"];
  }
  if (probe.outline.style === 'none' || !(probe.outline.width > 0)) {
    return ["aucun contour (outline) n'est tracé sur l'élément qui a le focus"];
  }
  const defects: string[] = [];
  for (const surface of surfaces) {
    const ratio = inkContrast(probe.outline.color, surface.color);
    if (ratio < NON_TEXT_MINIMUM) {
      defects.push(
        `contraste de ${ratio.toFixed(2)} avec le ${surface.name} (minimum ${NON_TEXT_MINIMUM})`,
      );
    }
  }
  return defects;
}

// Plus faible contraste entre le texte d'un message de la barre d'état et son fond. Le message et
// tous les éléments qu'il contient sont mesurés.
async function statusTextContrast(page: Page, testId: string): Promise<number> {
  const elements = await page.getByTestId(testId).locator('xpath=descendant-or-self::*').all();
  let lowest = Number.POSITIVE_INFINITY;
  for (const element of elements) {
    const probe = await element.evaluate(probeElement);
    lowest = Math.min(lowest, inkContrast(probe.color, flatten(probe.backgrounds)));
  }
  return lowest;
}

// Attend l'état voulu, puis vérifie que son texte se lit : contraste d'au moins 4,5:1.
async function expectReadableStatus(
  page: Page,
  testId: 'engine-status' | 'offline-status',
  state: string,
): Promise<void> {
  const status = page.getByTestId(testId);
  // La mise en cache qui précède l'état « ready » peut demander plus de temps que les autres états.
  await expect(status).toHaveAttribute('data-state', state, {
    timeout: state === 'ready' ? 30_000 : 10_000,
  });
  await expect(status).toBeVisible();
  await expect(status).toContainText(/\S/);
  await expect
    .poll(() => statusTextContrast(page, testId), {
      message: `contraste du texte de « ${testId} » dans l'état « ${state} » (minimum ${TEXT_MINIMUM})`,
      timeout: 5_000,
    })
    .toBeGreaterThanOrEqual(TEXT_MINIMUM);
}

// ---------------------------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------------------------

test.describe('aide de calcul du contraste', () => {
  test('retrouve les contrastes de référence, calculés à la main', () => {
    const white = { r: 255, g: 255, b: 255 };
    const black = { r: 0, g: 0, b: 0 };
    // Noir sur blanc : L = 0 et L = 1, donc (1 + 0,05) / (0 + 0,05) = 21.
    expect(contrastRatio(black, white)).toBeCloseTo(21, 6);
    expect(contrastRatio(white, black)).toBeCloseTo(21, 6);
    // Une couleur sur elle-même : 1.
    expect(contrastRatio(white, white)).toBeCloseTo(1, 6);

    // Gris #777777 sur blanc : 0x77 = 119 ; 119 / 255 = 0,4667 ;
    // ((0,4667 + 0,055) / 1,055) ^ 2,4 = 0,4945 ^ 2,4 = 0,1845 ; les trois composantes sont égales,
    // donc L = 0,1845 ; contraste = 1,05 / (0,1845 + 0,05) = 1,05 / 0,2345 = 4,48.
    expect(contrastRatio({ r: 119, g: 119, b: 119 }, white)).toBeCloseTo(4.48, 2);

    // Couleur --accent du thème clair, #C9741F = (201, 116, 31), sur --bg, #E7EBF0 = (231, 235, 240)
    // (valeurs de la réserve R4) :
    //   R : 201 / 255 = 0,7882 -> 0,7993 ^ 2,4 = 0,5841     231 / 255 = 0,9059 -> 0,9108 ^ 2,4 = 0,7991
    //   G : 116 / 255 = 0,4549 -> 0,4833 ^ 2,4 = 0,1747     235 / 255 = 0,9216 -> 0,9257 ^ 2,4 = 0,8308
    //   B :  31 / 255 = 0,1216 -> 0,1674 ^ 2,4 = 0,0137     240 / 255 = 0,9412 -> 0,9442 ^ 2,4 = 0,8714
    //   L accent = 0,2126 × 0,5841 + 0,7152 × 0,1747 + 0,0722 × 0,0137 = 0,2501
    //   L fond   = 0,2126 × 0,7991 + 0,7152 × 0,8308 + 0,0722 × 0,8714 = 0,8270
    //   contraste = (0,8270 + 0,05) / (0,2501 + 0,05) = 0,8770 / 0,3001 = 2,92
    expect(contrastRatio({ r: 201, g: 116, b: 31 }, { r: 231, g: 235, b: 240 })).toBeCloseTo(
      2.92,
      2,
    );
  });

  test('superpose une couleur transparente sur son fond', () => {
    const white = { r: 255, g: 255, b: 255 };
    // Noir à 50 % sur blanc : 0,5 × 0 + 0,5 × 255 = 127,5 pour chaque composante.
    expect(over({ r: 0, g: 0, b: 0, a: 0.5 }, white)).toEqual({ r: 127.5, g: 127.5, b: 127.5 });
    // Une couleur entièrement transparente laisse voir le fond : contraste de 1.
    expect(inkContrast({ r: 0, g: 0, b: 0, a: 0 }, white)).toBeCloseTo(1, 6);
    // Pile de fonds, du plus proche au plus lointain : un fond transparent, puis un fond opaque.
    expect(
      flatten([
        { r: 0, g: 0, b: 0, a: 0 },
        { r: 10, g: 20, b: 30, a: 1 },
      ]),
    ).toEqual({ r: 10, g: 20, b: 30 });
  });
});

test.describe('repère de la vue affichée dans la navigation', () => {
  for (const theme of THEMES) {
    test(`thème ${theme.label} : le bouton de la vue affichée porte un repère de forme, absent des autres boutons`, async ({
      page,
    }) => {
      await openApp(page);
      await chooseTheme(page, theme.id);

      // La vue par défaut, puis deux autres : le repère suit la vue affichée.
      for (const shown of ['plateau', 'exercices', 'memo'] as const) {
        await page.getByTestId(`nav-${shown}`).click();
        await expect(page.getByTestId(`view-${shown}`)).toBeVisible();
        // Ni survol ni focus : seul l'état « vue affichée » distingue les boutons.
        await page.mouse.move(0, 0);
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
        });

        const expected: Record<string, string> = {};
        for (const id of VIEW_IDS) {
          expected[id] = id === shown ? SHOWN_AND_MARKED : OTHER_AND_PLAIN;
        }
        await expect
          .poll(() => navigationSummary(page), {
            message: `boutons de navigation, vue « ${shown} » affichée, thème ${theme.label}`,
            timeout: 5_000,
          })
          .toEqual(expected);
      }
    });
  }
});

test.describe('contour de focus', () => {
  const TARGETS = [
    {
      testId: 'nav-plateau',
      label: 'le bouton de la vue affichée',
      backdrop: 'fond de la barre de navigation',
    },
    {
      testId: 'nav-console',
      label: "le bouton d'une autre vue",
      backdrop: 'fond de la barre de navigation',
    },
    {
      testId: 'theme-select',
      label: 'le sélecteur de thème',
      backdrop: 'fond de la barre haute',
    },
  ] as const;

  for (const theme of THEMES) {
    for (const target of TARGETS) {
      test(`thème ${theme.label} : sur ${target.label}, le contour de focus contraste d'au moins 3:1 avec les fonds voisins`, async ({
        page,
      }) => {
        await openApp(page);
        await chooseTheme(page, theme.id);
        // Le thème est mémorisé : un rechargement repart d'une page sans focus, dans ce thème.
        await page.reload();
        await expect(page.getByTestId('view-plateau')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme.id);

        // Focus posé au clavier, comme le ferait un utilisateur sans souris.
        await tabTo(page, target.testId);
        await expect(page.getByTestId(target.testId)).toBeFocused();

        await expect
          .poll(
            async () => {
              const body = await page.locator('body').evaluate(probeElement);
              const probe = await page.getByTestId(target.testId).evaluate(probeElement);
              return focusRingDefects(probe, [
                { name: 'fond de la page', color: flatten(body.backgrounds) },
                { name: target.backdrop, color: flatten(probe.backgrounds.slice(1)) },
              ]);
            },
            {
              message: `défauts du contour de focus sur « ${target.testId} », thème ${theme.label}`,
              timeout: 5_000,
            },
          )
          .toEqual([]);
      });
    }
  }
});

test.describe("texte de la barre d'état", () => {
  for (const theme of THEMES) {
    test.describe(`thème ${theme.label}`, () => {
      test('moteur prêt et application disponible hors ligne : textes lisibles', async ({
        page,
      }) => {
        await openApp(page);
        await chooseTheme(page, theme.id);
        await expectReadableStatus(page, 'engine-status', 'ready');
        await expectReadableStatus(page, 'offline-status', 'ready');
      });

      test('moteur en cours de démarrage : texte lisible', async ({
        page,
        browser,
        baseURL,
        viewport,
      }) => {
        const base = requireBaseURL(baseURL);
        const workerUrls = await engineWorkerUrls(page);
        expect(workerUrls.length).toBeGreaterThanOrEqual(1);

        const context = await newContextWithoutServiceWorker(browser, base, viewport);
        try {
          const heldPage = await context.newPage();
          // Le script du Worker est retenu : le moteur reste en cours de démarrage.
          let release: () => void = () => {};
          const gate = new Promise<void>((resolve) => {
            release = resolve;
          });
          await heldPage.route(
            (url) => workerUrls.includes(url.href),
            async (route) => {
              await gate;
              await route.continue();
            },
          );

          await openApp(heldPage);
          await chooseTheme(heldPage, theme.id);
          await expectReadableStatus(heldPage, 'engine-status', 'starting');
          release();
          await expect(heldPage.getByTestId('engine-status')).toHaveAttribute(
            'data-state',
            'ready',
          );
        } finally {
          await context.close();
        }
      });

      test('moteur en erreur : texte lisible', async ({ page, browser, baseURL, viewport }) => {
        const base = requireBaseURL(baseURL);
        const workerUrls = await engineWorkerUrls(page);
        expect(workerUrls.length).toBeGreaterThanOrEqual(1);

        const context = await newContextWithoutServiceWorker(browser, base, viewport);
        try {
          const brokenPage = await context.newPage();
          await brokenPage.route(
            (url) => workerUrls.includes(url.href),
            (route) => route.abort('failed'),
          );

          await openApp(brokenPage);
          await chooseTheme(brokenPage, theme.id);
          await expectReadableStatus(brokenPage, 'engine-status', 'error');
        } finally {
          await context.close();
        }
      });

      test('préparation du mode hors ligne en cours : texte lisible', async ({
        page,
        context,
        baseURL,
      }) => {
        const base = requireBaseURL(baseURL);
        // Le script du service worker est retenu : la préparation reste en cours.
        let release: () => void = () => {};
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        let held = 0;
        await context.route(`${base}${SERVICE_WORKER_FILE}`, async (route) => {
          held += 1;
          await gate;
          await route.continue();
        });

        await openApp(page);
        await chooseTheme(page, theme.id);
        await expect.poll(() => held).toBeGreaterThanOrEqual(1);
        await expectReadableStatus(page, 'offline-status', 'pending');
        release();
        await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
          timeout: 30_000,
        });
      });

      test('mode hors ligne impossible avec ce navigateur : texte lisible', async ({ page }) => {
        // Navigateur sans service worker : la propriété navigator.serviceWorker n'existe pas.
        await page.addInitScript(() => {
          Reflect.deleteProperty(Navigator.prototype, 'serviceWorker');
        });
        await openApp(page);
        await chooseTheme(page, theme.id);
        await expectReadableStatus(page, 'offline-status', 'unsupported');
      });

      // État introduit par la réserve R2 (voir pwa.spec.ts) : le service worker ne s'enregistre pas.
      test("mode hors ligne indisponible après l'échec du service worker : texte lisible", async ({
        page,
        context,
        baseURL,
      }) => {
        const base = requireBaseURL(baseURL);
        let intercepted = 0;
        await context.route(`${base}${SERVICE_WORKER_FILE}`, async (route) => {
          intercepted += 1;
          await route.fulfill({ status: 404, contentType: 'text/plain', body: 'Introuvable' });
        });

        await openApp(page);
        await chooseTheme(page, theme.id);
        await expect.poll(() => intercepted).toBeGreaterThanOrEqual(1);
        await expectReadableStatus(page, 'offline-status', 'error');
      });
    });
  }
});
