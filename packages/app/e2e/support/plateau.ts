// Outils des parcours de la vue Plateau (contrat du lot L2, parties 4 et 5).
//
// Les parcours n'utilisent que les identifiants de test et les attributs de la partie 4.2 du
// contrat, et la sauvegarde locale (partie 4.6, puis partie 9.3, point 13 : base IndexedDB
// « labo-sono », magasin « state », clé « document »), qui donne le document reçu du moteur :
// positions, câbles, visées, sondes.
//
// Lectures retenues là où le contrat ne fixe pas la forme (signalées au chef de projet) :
// - le rectangle de « zone-<id> » à l'écran est celui de la zone, à l'échelle du plan : il sert à
//   convertir des mètres en pixels, quel que soit le zoom ;
// - le centre du rectangle de « device-<id>-<part> » et de « source-<id> » n'est pas un port : on
//   y saisit l'objet pour le sélectionner ou le déplacer ;
// - « data-faults » et « data-warnings » portent les codes séparés par une espace (vide : aucun) ;
// - réglage numérique : champ « input » de type « number » ou « range » ; booléen : case à cocher ;
//   liste : « select » dont les valeurs sont celles du catalogue ;
// - « inspector-effort », « inspector-aim-source » et « inspector-cable-length » sont des listes
//   « select » ; « inspector-aim-distance » est un champ « number », en mètres ;
// - dans le choix du câble, l'option et la longueur retenues portent data-selected="true", et une
//   longueur trop courte est désactivée.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { displayedValues, plain, TOLERANCE_DB } from './screen';

// Sauvegarde locale (contrat, partie 9.3, point 13) : base IndexedDB « labo-sono », version 1,
// magasin d'objets « state », clé « document » ; la valeur est le texte JSON.stringify(document).
export const SAVE_DB = { name: 'labo-sono', version: 1, store: 'state', key: 'document' } as const;
// Ancienne clé du stockage simple (partie 4.6) : plus rien n'y est écrit.
export const LEGACY_STORAGE_KEY = 'labo-sono:document';
// État de la sauvegarde, porté par « data-save » sur le conteneur « plateau » (point 14).
export type SaveState = 'pending' | 'saved' | 'failed';
// Export (contrat, partie 4.6).
export const EXPORT_FILE_NAME = 'labo-sono-plateau.json';
// Document (contrat, partie 2.2).
export const DOCUMENT_FORMAT = 'labo-sono-installation';
export const DOCUMENT_VERSION = 1;
export const DOCUMENT_KEYS = [
  'format',
  'installation',
  'layout',
  'plan',
  'probes',
  'seq',
  'version',
] as const;

// Pas de la grille du plan, en mètres (contrat, partie 7.4).
export const GRID_M = 0.25;
// Critère d'acceptation : au plus 60 clics ou glisser (contrat, partie 5, point 3).
export const MAX_GESTURES = 60;

// Plan « Petite salle » (contrat, partie 7.3).
export const PLAN = {
  id: 'small-venue',
  label: 'Petite salle',
  widthM: 16,
  depthM: 12,
  zones: [
    { id: 'stage', label: 'Scène', xM: 3, yM: 0, widthM: 10, depthM: 4 },
    { id: 'audience', label: 'Salle', xM: 0, yM: 4, widthM: 16, depthM: 8 },
    { id: 'control', label: 'Régie', xM: 6.5, yM: 10, widthM: 3, depthM: 2 },
  ],
} as const;

// Version locale : un seul fichier, ouvert en file:// (ce fichier est dans packages/app/e2e/support).
export const LOCAL_FILE = path.resolve(import.meta.dirname, '../../local/dist/labo-sono.html');
export const LOCAL_URL = pathToFileURL(LOCAL_FILE).href;

// États d'un port, en toutes lettres (PRD, section 6 : « absent, correct, trop faible, saturation,
// coupure »).
export const STATUS_WORDS = {
  absent: /absent/i,
  ok: /correct/i,
  low: /faible/i,
  clipping: /saturation/i,
  cut: /coup/i,
} as const;
export type PortStatus = keyof typeof STATUS_WORDS;

export interface PlanPoint {
  xM: number;
  yM: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface PortRef {
  device: string;
  port: string;
}

// Document sauvegardé : forme du contrat (partie 2.2), réduite à ce que lisent les parcours.
export interface StoredDocument {
  format: string;
  version: number;
  plan: string;
  seq: number;
  installation: {
    devices: { id: string; def: string; params: Record<string, boolean | number | string> }[];
    cables: { id: string; def: string; lengthM: number; ends: [PortRef, PortRef] }[];
    acousticSources: { id: string; profile: string; effort: string }[];
    placements: { source: string; microphone: string; distanceM: number }[];
  };
  layout: {
    devices: Record<string, Record<string, PlanPoint>>;
    sources: Record<string, PlanPoint>;
  };
  probes: { id: string; cable: string }[];
}

export interface PortReading {
  status: string | null;
  occupied: string | null;
  // null : attribut absent. Liste vide : aucun défaut.
  faults: string[] | null;
  warnings: string[] | null;
}

type ObjectKind = 'device' | 'cable' | 'source' | 'probe';

// Identifiants créés par le moteur : d<n>, c<n>, s<n>, p<n> (contrat, partie 2.3).
const OBJECT_PATTERNS: Record<ObjectKind, RegExp> = {
  device: /^device-(d\d+)-.+$/,
  cable: /^cable-(c\d+)$/,
  source: /^source-(s\d+)$/,
  probe: /^probe-(p\d+)$/,
};

// Point du plan où aucun parcours ne pose d'objet : un clic y tombe « dans le vide ».
export const EMPTY_SPOT: PlanPoint = { xM: 15.5, yM: 11.5 };

function codes(raw: string | null): string[] | null {
  return raw === null ? null : raw.split(/[\s,]+/).filter((code) => code !== '');
}

async function requireBox(
  target: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("l'élément visé n'a pas de rectangle à l'écran");
  }
  return box;
}

export class Plateau {
  // Nombre de gestes faits à la souris : un clic ou un glisser compte pour un geste ; un choix dans
  // une liste déroulante compte pour deux (ouvrir la liste, choisir).
  gestures = 0;

  constructor(readonly page: Page) {}

  // --- Éléments -------------------------------------------------------------------------------

  get plan(): Locator {
    return this.page.getByTestId('plan');
  }

  get inspector(): Locator {
    return this.page.getByTestId('inspector');
  }

  get chooser(): Locator {
    return this.page.getByTestId('cable-chooser');
  }

  get toast(): Locator {
    return this.page.getByTestId('toast').last();
  }

  get undo(): Locator {
    return this.page.getByTestId('undo');
  }

  get redo(): Locator {
    return this.page.getByTestId('redo');
  }

  device(id: string, part = 'main'): Locator {
    return this.page.getByTestId(`device-${id}-${part}`);
  }

  port(ref: PortRef): Locator {
    return this.page.getByTestId(`port-${ref.device}-${ref.port}`);
  }

  cable(id: string): Locator {
    return this.page.getByTestId(`cable-${id}`);
  }

  source(id: string): Locator {
    return this.page.getByTestId(`source-${id}`);
  }

  probe(id: string): Locator {
    return this.page.getByTestId(`probe-${id}`);
  }

  param(id: string): Locator {
    return this.page.getByTestId(`inspector-param-${id}`);
  }

  // --- Gestes comptés -------------------------------------------------------------------------

  async click(target: Locator): Promise<void> {
    await target.click();
    this.gestures += 1;
  }

  async clickAt(point: ScreenPoint): Promise<void> {
    await this.page.mouse.click(point.x, point.y);
    this.gestures += 1;
  }

  // Glisser : appui, déplacement en plusieurs pas (pour que l'interface voie le mouvement), lâcher.
  async drag(from: ScreenPoint, to: ScreenPoint): Promise<void> {
    await this.pressAndMove(from, to);
    await this.page.mouse.up();
    this.gestures += 1;
  }

  // Début d'un glisser, sans le lâcher : sert à observer l'état pendant le geste.
  async pressAndMove(from: ScreenPoint, to: ScreenPoint): Promise<void> {
    const { mouse } = this.page;
    await mouse.move(from.x, from.y);
    await mouse.down();
    await mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
    await mouse.move(to.x, to.y, { steps: 6 });
  }

  // Choix dans une liste déroulante : deux gestes à la souris.
  async choose(select: Locator, value: string): Promise<void> {
    await select.selectOption(value);
    this.gestures += 2;
  }

  // --- Géométrie du plan ----------------------------------------------------------------------

  // Échelle du plan à l'écran, déduite du rectangle de la zone « Salle » (0 à 16 m en largeur,
  // 4 à 12 m en profondeur) : origine du plan en pixels et nombre de pixels par mètre.
  async scale(): Promise<{ originX: number; originY: number; pxPerM: number }> {
    const audience = PLAN.zones[1];
    const box = await requireBox(this.page.getByTestId(`zone-${audience.id}`));
    const pxPerM = box.width / audience.widthM;
    return { originX: box.x, originY: box.y - audience.yM * pxPerM, pxPerM };
  }

  async screenPoint(point: PlanPoint): Promise<ScreenPoint> {
    const { originX, originY, pxPerM } = await this.scale();
    return { x: originX + point.xM * pxPerM, y: originY + point.yM * pxPerM };
  }

  async planPoint(point: ScreenPoint): Promise<PlanPoint> {
    const { originX, originY, pxPerM } = await this.scale();
    return { xM: (point.x - originX) / pxPerM, yM: (point.y - originY) / pxPerM };
  }

  async center(target: Locator): Promise<ScreenPoint> {
    await target.scrollIntoViewIfNeeded();
    const box = await requireBox(target);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  // Point milieu du tracé d'un câble, à l'écran : un clic au centre du rectangle englobant
  // manquerait un tracé courbe.
  async cableMiddle(id: string): Promise<ScreenPoint> {
    const cable = this.cable(id);
    await expect(cable).toBeVisible();
    const middle = await cable.evaluate((element) => {
      const shapes =
        element instanceof SVGGeometryElement
          ? [element]
          : [...element.querySelectorAll('path, line, polyline')];
      const shape = shapes.find(
        (candidate): candidate is SVGGeometryElement => candidate instanceof SVGGeometryElement,
      );
      const matrix = shape?.getScreenCTM() ?? null;
      if (shape === undefined || matrix === null) {
        return null;
      }
      const local = shape.getPointAtLength(shape.getTotalLength() / 2);
      const onScreen = new DOMPoint(local.x, local.y).matrixTransform(matrix);
      return { x: onScreen.x, y: onScreen.y };
    });
    return middle ?? (await this.center(cable));
  }

  // --- Objets du plateau ----------------------------------------------------------------------

  async objectIds(kind: ObjectKind): Promise<string[]> {
    const testIds = await this.page
      .locator('[data-testid]')
      .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-testid')));
    const ids = new Set<string>();
    for (const testId of testIds) {
      const match = testId === null ? null : OBJECT_PATTERNS[kind].exec(testId);
      if (match?.[1] !== undefined) {
        ids.add(match[1]);
      }
    }
    return [...ids];
  }

  // Attend l'objet créé par le geste qui vient d'être fait, et rend son identifiant. « before » est
  // la liste rendue par objectIds avant le geste.
  async created(kind: ObjectKind, before: string[]): Promise<string> {
    let fresh: string[] = [];
    await expect
      .poll(
        async () => {
          fresh = (await this.objectIds(kind)).filter((id) => !before.includes(id));
          return fresh.length;
        },
        { message: `un objet « ${kind} » de plus est attendu sur le plateau` },
      )
      .toBe(1);
    const id = fresh[0];
    if (id === undefined) {
      throw new Error(`aucun objet « ${kind} » créé`);
    }
    return id;
  }

  private async dropFromPalette(testId: string, at: PlanPoint): Promise<void> {
    const item = this.page.getByTestId(testId);
    await expect(item).toBeVisible();
    const from = await this.center(item);
    const to = await this.screenPoint(at);
    await this.drag(from, to);
  }

  // Pose par glisser-déposer depuis la palette : un geste. Rend l'identifiant de l'appareil.
  async poseDevice(def: string, at: PlanPoint): Promise<string> {
    const before = await this.objectIds('device');
    await this.dropFromPalette(`palette-item-${def}`, at);
    return this.created('device', before);
  }

  // Pose par clic sur la palette : un geste.
  async poseDeviceByClick(def: string): Promise<string> {
    const before = await this.objectIds('device');
    await this.click(this.page.getByTestId(`palette-item-${def}`));
    return this.created('device', before);
  }

  async poseSource(profile: string, at: PlanPoint): Promise<string> {
    const before = await this.objectIds('source');
    await this.dropFromPalette(`palette-source-${profile}`, at);
    return this.created('source', before);
  }

  async poseSourceByClick(profile: string): Promise<string> {
    const before = await this.objectIds('source');
    await this.click(this.page.getByTestId(`palette-source-${profile}`));
    return this.created('source', before);
  }

  // Glisse un objet du plan d'un déplacement donné en mètres : un geste.
  async dragBy(target: Locator, delta: PlanPoint): Promise<void> {
    const from = await this.center(target);
    const { pxPerM } = await this.scale();
    await this.drag(from, { x: from.x + delta.xM * pxPerM, y: from.y + delta.yM * pxPerM });
  }

  // --- Sélection ------------------------------------------------------------------------------

  async selectDevice(id: string, part = 'main'): Promise<void> {
    await this.click(this.device(id, part));
    await expect(this.device(id, part)).toHaveAttribute('data-selected', 'true');
    await expect(this.inspector).toHaveAttribute('data-kind', 'device');
  }

  async selectCable(id: string): Promise<void> {
    await this.clickAt(await this.cableMiddle(id));
    await expect(this.cable(id)).toHaveAttribute('data-selected', 'true');
    await expect(this.inspector).toHaveAttribute('data-kind', 'cable');
  }

  async selectSource(id: string): Promise<void> {
    await this.click(this.source(id));
    await expect(this.inspector).toHaveAttribute('data-kind', 'source');
  }

  // --- Câblage --------------------------------------------------------------------------------

  // Relie deux ports à la souris, sans valider : le choix du câble s'ouvre, ou un refus s'affiche.
  // Deux clics, ou un glisser.
  async link(a: PortRef, b: PortRef, by: 'click' | 'drag' = 'click'): Promise<void> {
    if (by === 'drag') {
      await this.drag(await this.center(this.port(a)), await this.center(this.port(b)));
      return;
    }
    await this.click(this.port(a));
    await this.click(this.port(b));
  }

  // Pose un câble entre deux ports : choix proposé validé tel quel, sauf modèle ou longueur
  // demandés. Rend l'identifiant du câble.
  async connect(
    a: PortRef,
    b: PortRef,
    options: { def?: string; lengthM?: number; by?: 'click' | 'drag' } = {},
  ): Promise<string> {
    const before = await this.objectIds('cable');
    await this.link(a, b, options.by ?? 'click');
    await expect(this.chooser).toBeVisible();
    if (options.def !== undefined) {
      await this.click(this.page.getByTestId(`cable-option-${options.def}`));
    }
    if (options.lengthM !== undefined) {
      await this.click(this.page.getByTestId(`cable-length-${options.lengthM}`));
    }
    await this.click(this.page.getByTestId('cable-confirm'));
    await expect(this.chooser).toBeHidden();
    return this.created('cable', before);
  }

  // --- Inspecteur -----------------------------------------------------------------------------

  // Écrit une valeur dans un champ numérique de l'inspecteur (clavier : geste non compté).
  async setNumber(field: Locator, value: number): Promise<void> {
    await field.fill(String(value));
    await field.blur();
  }

  // Vise une source avec un micro : micro sélectionné, source choisie dans l'inspecteur.
  async aim(microphone: string, source: string): Promise<void> {
    await this.selectDevice(microphone);
    await this.choose(this.page.getByTestId('inspector-aim-source'), source);
    await expect(this.page.getByTestId(`aim-${microphone}`)).toBeVisible();
  }

  // Pose une sonde sur un câble. Rend l'identifiant de la sonde.
  async addProbe(cable: string): Promise<string> {
    const before = await this.objectIds('probe');
    await this.selectCable(cable);
    await this.click(this.page.getByTestId('inspector-add-probe'));
    return this.created('probe', before);
  }

  // --- État calculé ---------------------------------------------------------------------------

  async portReading(ref: PortRef): Promise<PortReading> {
    const port = this.port(ref);
    return {
      status: await port.getAttribute('data-status'),
      occupied: await port.getAttribute('data-occupied'),
      faults: codes(await port.getAttribute('data-faults')),
      warnings: codes(await port.getAttribute('data-warnings')),
    };
  }

  async expectStatus(ref: PortRef, status: PortStatus): Promise<void> {
    await expect(this.port(ref)).toHaveAttribute('data-status', status);
  }

  // Défauts portés par un ensemble de ports, sans doublon, triés.
  async faultsOn(refs: PortRef[]): Promise<string[]> {
    const found = new Set<string>();
    for (const ref of refs) {
      for (const code of (await this.portReading(ref)).faults ?? ['attribut data-faults absent']) {
        found.add(code);
      }
    }
    return [...found].sort();
  }

  // Attribut « data-faults » ou « data-warnings » de chaque port affiché, par identifiant de test.
  async marksByPort(attribute: 'data-faults' | 'data-warnings'): Promise<Record<string, string>> {
    const entries = await this.page
      .locator('[data-testid^="port-"]')
      .evaluateAll(
        (elements, name) =>
          elements.map((element): [string, string] => [
            element.getAttribute('data-testid') ?? '',
            element.getAttribute(name) ?? 'attribut absent',
          ]),
        attribute,
      );
    return Object.fromEntries(entries);
  }

  // Refus affiché : message visible, annoncé, avec son code et une phrase. Rend la phrase.
  async expectRefusal(code: string): Promise<string> {
    await expect(this.toast).toBeVisible();
    await expect(this.toast).toHaveAttribute('data-code', code);
    await expect(this.toast).toHaveAttribute('role', 'status');
    const text = plain(await this.toast.innerText());
    // Une phrase en français, pas le code seul.
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toBe(code);
    // « Aucun identifiant interne dans un message » (contrat, partie 8.1, point 8) : ni « c4 », ni
    // « d2 », ni le code du refus.
    expect(text).not.toMatch(/\b[dcsp]\d+\b/);
    expect(text).not.toContain(code);
    return text;
  }

  // Le texte affiché donne un niveau à 0,1 dB de la valeur attendue, dans l'unité voulue, avec au
  // moins une décimale. La marge ajoute l'arrondi d'affichage (une demi-unité du dernier chiffre).
  async expectLevel(target: Locator, expected: number, unit: 'dBu' | 'dBFS'): Promise<void> {
    await expect
      .poll(
        async () => {
          const values = displayedValues(await target.innerText()).filter(
            (value) => value.unit === unit && value.decimals >= 1,
          );
          return values.some(
            (value) =>
              Math.abs(value.value - expected) <= TOLERANCE_DB + 0.5 * 10 ** -value.decimals + 1e-9,
          );
        },
        { message: `niveau attendu : ${expected.toFixed(2)} ${unit}, à 0,1 dB près` },
      )
      .toBe(true);
  }

  // --- Sauvegarde locale ----------------------------------------------------------------------

  // Texte sauvegardé dans IndexedDB, ou null s'il n'y en a pas.
  async storedText(): Promise<string | null> {
    return readSavedText(this.page);
  }

  // Attend que le document présent soit écrit : à faire avant de recharger la page ou de toucher
  // à la sauvegarde.
  async expectSaveState(state: SaveState): Promise<void> {
    await expect(this.page.getByTestId('plateau')).toHaveAttribute('data-save', state);
  }

  async storedDocument(): Promise<StoredDocument | null> {
    const text = await this.storedText();
    return text === null ? null : (JSON.parse(text) as StoredDocument);
  }

  // Lecture d'une partie du document sauvegardé, à employer avec expect.poll : la sauvegarde suit
  // la réponse du moteur.
  async stored<T>(read: (document: StoredDocument) => T): Promise<T | null> {
    const document = await this.storedDocument();
    return document === null ? null : read(document);
  }

  async devicePosition(id: string, part = 'main'): Promise<PlanPoint | null> {
    return this.stored((document) => document.layout.devices[id]?.[part] ?? null);
  }

  async sourcePosition(id: string): Promise<PlanPoint | null> {
    return this.stored((document) => document.layout.sources[id] ?? null);
  }
}

async function ready(page: Page): Promise<Plateau> {
  await expect(page.getByTestId('plateau')).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  // La session est ouverte : le plan du document est affiché.
  await expect(page.getByTestId('plan')).toHaveAttribute('data-plan', PLAN.id);
  return new Plateau(page);
}

// Ouvre la PWA servie sous le dossier de déploiement, sur la vue Plateau.
export async function openPlateau(page: Page): Promise<Plateau> {
  await page.goto('./');
  return ready(page);
}

// Ouvre la version locale, en file://, sur la vue Plateau.
export async function openLocalPlateau(page: Page): Promise<Plateau> {
  expect(
    existsSync(LOCAL_FILE),
    `fichier absent : ${LOCAL_FILE}. « pnpm build:local » doit tourner avant ces parcours.`,
  ).toBe(true);
  await page.goto(LOCAL_URL);
  return ready(page);
}

// Après un rechargement de la page : même attente qu'à l'ouverture. Avant de recharger, on attend
// que le document présent soit écrit (data-save="saved") : l'écriture dans IndexedDB ne se fait
// pas dans l'instant.
export async function reloadPlateau(plateau: Plateau): Promise<Plateau> {
  await plateau.expectSaveState('saved');
  await plateau.page.reload();
  return ready(plateau.page);
}

// --- Sauvegarde locale, lue et écrite par le parcours ------------------------------------------

// Lit le texte sauvegardé. Une base absente, un magasin absent ou une clé absente rendent null.
// La base n'est jamais créée par cette lecture : l'application doit pouvoir la créer elle-même.
export async function readSavedText(page: Page): Promise<string | null> {
  return page.evaluate(async ({ name, store, key }) => {
    const known = await indexedDB.databases();
    if (!known.some((entry) => entry.name === name)) {
      return null;
    }
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(new Error(`ouverture de la base impossible : ${String(request.error)}`));
      };
    });
    try {
      if (!db.objectStoreNames.contains(store)) {
        return null;
      }
      const value = await new Promise<unknown>((resolve, reject) => {
        const request = db.transaction(store, 'readonly').objectStore(store).get(key);
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(new Error(`lecture de la sauvegarde impossible : ${String(request.error)}`));
        };
      });
      if (value === undefined) {
        return null;
      }
      if (typeof value !== 'string') {
        // Contrat, point 13 : « la valeur est le texte JSON.stringify(document) ».
        throw new Error(`la sauvegarde doit être un texte, pas une valeur de type ${typeof value}`);
      }
      return value;
    } finally {
      db.close();
    }
  }, SAVE_DB);
}

// Écrit un texte à la place de la sauvegarde, ou la retire (null). La base est créée à la forme du
// contrat si elle n'existe pas encore.
export async function writeSavedText(page: Page, text: string | null): Promise<void> {
  await page.evaluate(
    async ({ name, version, store, key, value }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name, version);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(store)) {
            request.result.createObjectStore(store);
          }
        };
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(new Error(`ouverture de la base impossible : ${String(request.error)}`));
        };
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(store, 'readwrite');
          if (value === null) {
            transaction.objectStore(store).delete(key);
          } else {
            transaction.objectStore(store).put(value, key);
          }
          transaction.oncomplete = () => {
            resolve();
          };
          transaction.onerror = () => {
            reject(new Error(`écriture impossible : ${String(transaction.error)}`));
          };
          transaction.onabort = () => {
            reject(new Error(`écriture abandonnée : ${String(transaction.error)}`));
          };
        });
      } finally {
        db.close();
      }
    },
    { ...SAVE_DB, value: text },
  );
}

// Texte écrit sous l'ancienne clé du stockage simple, ou null.
export async function legacyStoredText(page: Page): Promise<string | null> {
  return page.evaluate((key) => localStorage.getItem(key), LEGACY_STORAGE_KEY);
}

// --- Clavier ----------------------------------------------------------------------------------

export async function focusedTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
}

// Avance au clavier jusqu'à l'élément voulu, sans jamais utiliser la souris. La palette compte
// plusieurs dizaines d'éléments : la limite est large.
export async function tabTo(
  page: Page,
  testId: string,
  key: 'Tab' | 'Shift+Tab' = 'Tab',
  maxPresses = 400,
): Promise<void> {
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press(key);
    if ((await focusedTestId(page)) === testId) {
      return;
    }
  }
  throw new Error(`« ${testId} » n'a pas reçu le focus après ${maxPresses} appuis sur ${key}`);
}

// --- Montages réutilisés ----------------------------------------------------------------------

export interface VoiceLine {
  voice: string;
  microphone: string;
  input: string;
  cable: string;
}

// Une voix chantée, un micro chant et une entrée micro reliés par un câble XLR.
// Le micro est en (4 ; 3) et l'entrée en (9 ; 3) : 5 m en ligne droite, donc le câble proposé est
// celui de 5 m (longueurs du câble XLR : 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 ; 30 m, contrat, partie 7.2).
export const VOICE_LINE_POSITIONS = {
  voice: { xM: 4, yM: 1 },
  microphone: { xM: 4, yM: 3 },
  input: { xM: 9, yM: 3 },
} as const;

export async function buildVoiceLine(
  plateau: Plateau,
  options: { aim?: boolean } = {},
): Promise<VoiceLine> {
  const voice = await plateau.poseSource('sung-voice', VOICE_LINE_POSITIONS.voice);
  const microphone = await plateau.poseDevice('mic-dynamic-vocal', VOICE_LINE_POSITIONS.microphone);
  const input = await plateau.poseDevice('input-mic', VOICE_LINE_POSITIONS.input);
  const cable = await plateau.connect(
    { device: microphone, port: 'out' },
    { device: input, port: 'in' },
  );
  if (options.aim === true) {
    await plateau.aim(microphone, voice);
  }
  return { voice, microphone, input, cable };
}

// --- Ligne amplifiée : voix, micro, entrée micro, ampli ---------------------------------------

export interface AmplifiedLine extends VoiceLine {
  amp: string;
  // Câble de la sortie ligne de l'entrée micro vers l'entrée 1 de l'ampli.
  lineCable: string;
}

export interface AmplifiedLinePositions {
  voice: PlanPoint;
  microphone: PlanPoint;
  input: PlanPoint;
  amp: PlanPoint;
}

// Par défaut : tout dans la salle, l'entrée micro et l'ampli à 4 m l'un de l'autre.
export const AMPLIFIED_LINE_POSITIONS: AmplifiedLinePositions = {
  voice: { xM: 2, yM: 5.5 },
  microphone: { xM: 2, yM: 7 },
  input: { xM: 6, yM: 7 },
  amp: { xM: 10, yM: 7 },
};

// États par lesquels « walkLineStatuses » fait passer le câble de ligne, dans l'ordre.
export const LINE_STATUSES = ['absent', 'low', 'ok', 'clipping'] as const;

// Une voix chantée, un micro chant, une entrée micro et un ampli : le câble entre l'entrée micro
// et l'ampli transporte un signal de niveau ligne, qui peut prendre les quatre états atteignables
// au lot L2 (absent, trop faible, correct, saturation).
export async function buildAmplifiedLine(
  plateau: Plateau,
  at: AmplifiedLinePositions = AMPLIFIED_LINE_POSITIONS,
): Promise<AmplifiedLine> {
  const voice = await plateau.poseSource('sung-voice', at.voice);
  const microphone = await plateau.poseDevice('mic-dynamic-vocal', at.microphone);
  const input = await plateau.poseDevice('input-mic', at.input);
  const amp = await plateau.poseDevice('amp-2ch', at.amp);
  const cable = await plateau.connect(
    { device: microphone, port: 'out' },
    { device: input, port: 'in' },
  );
  const lineCable = await plateau.connect(
    { device: input, port: 'out' },
    { device: amp, port: 'in-1' },
  );
  return { voice, microphone, input, amp, cable, lineCable };
}

// Fait passer le câble de ligne par quatre états. Avant chaque visite, plus rien n'est
// sélectionné : le câble est dessiné dans son état ordinaire.
// Niveaux calculés à la main (mêmes valeurs que dans plateau-accessibilite.spec.ts) :
//   voix chantée au niveau moyen : 77 dB SPL moyens à 1 m, crête à 77 + 14 = 91 dB SPL ;
//   à 0,10 m : 91 + 20 log(1 / 0,10) = 111 dB SPL, soit 10^((111 - 94) / 20) = 7,08 Pa ;
//   micro chant, 1,85 mV/Pa : 13,10 mV, soit -35,44 dBu à vide ; chargé par 2 kΩ (300 Ω de
//   source) : -1,21 dB, soit -36,66 dBu à l'entrée micro ;
//   sortie ligne de l'entrée micro (100 Ω) chargée par l'entrée de l'ampli : moins de 0,5 dB de
//   perte dès 2 kΩ de charge (20 log(2000 / 2100) = -0,42 dB), soit -36,66 dBu + gain, à 0,5 dB
//   près.
// - sans visée : aucun signal, « absent » ;
// - visée, gain 0 : environ -37 dBu, sous 0 dBu (seuil « trop faible » d'un point ligne), « low » ;
// - gain 40 : environ +3 dBu, dans la fenêtre de 0 à +9 dBu, « ok » ;
// - gain 70 : +33 dBu demandés pour +22 dBu au plus en sortie, « clipping ».
export async function walkLineStatuses(
  plateau: Plateau,
  line: AmplifiedLine,
  visit: (status: (typeof LINE_STATUSES)[number]) => Promise<void>,
): Promise<void> {
  const { page } = plateau;
  const cable = plateau.cable(line.lineCable);
  const deselect = async (): Promise<void> => {
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
  };
  const setGain = async (gain: number): Promise<void> => {
    await plateau.selectDevice(line.input);
    await plateau.setNumber(plateau.param('gain'), gain);
  };

  // Le niveau de jeu est fixé : le calcul ne dépend pas du niveau proposé à la pose.
  await plateau.selectSource(line.voice);
  await plateau.choose(page.getByTestId('inspector-effort'), 'medium');
  await expect(plateau.source(line.voice)).toHaveAttribute('data-effort', 'medium');

  await deselect();
  await expect(cable).toHaveAttribute('data-status', 'absent');
  await visit('absent');

  await plateau.aim(line.microphone, line.voice);
  await setGain(0);
  await expect(cable).toHaveAttribute('data-status', 'low');
  await deselect();
  await visit('low');

  await setGain(40);
  await expect(cable).toHaveAttribute('data-status', 'ok');
  await deselect();
  await visit('ok');

  await setGain(70);
  await expect(cable).toHaveAttribute('data-status', 'clipping');
  await deselect();
  await visit('clipping');
}

export interface CriterionChain {
  voice: string;
  microphone: string;
  guitar: string;
  di: string;
  inputVoice: string;
  inputGuitar: string;
  amp: string;
  speakerLeft: string;
  speakerRight: string;
  cables: {
    guitarToDi: string;
    micToInput: string;
    diToInput: string;
    inputVoiceToAmp: string;
    inputGuitarToAmp: string;
    ampToLeft: string;
    ampToRight: string;
  };
}

// Positions de la chaîne du critère sur le plan « Petite salle », en mètres. Deux objets voisins
// sont à 2,5 m au moins l'un de l'autre, pour que leurs symboles ne se recouvrent pas.
//
// Distances à couvrir, en ligne droite, et longueur proposée (la plus courte qui convient) :
//   guitare (11 ; 0,75) vers boîte de direct (11 ; 3,25) : 2,5 m, jack TS de 3 m
//     (longueurs 1,5 ; 3 ; 6 ; 9) : sous les 6 m de la liaison asymétrique, donc aucun défaut ;
//   micro (4 ; 3,25) vers entrée (5 ; 9) : racine(1² + 5,75²) = 5,84 m, XLR de 10 m ;
//   boîte de direct (11 ; 3,25) vers entrée (11 ; 9) : 5,75 m, XLR de 10 m ;
//   entrées (5 ; 9) et (11 ; 9) vers ampli (8 ; 7) : racine(3² + 2²) = 3,61 m, XLR de 5 m ;
//   ampli (8 ; 7) vers enceintes (2 ; 5) et (14 ; 5) : racine(6² + 2²) = 6,32 m, speakON de 10 m.
export const CRITERION_POSITIONS = {
  voice: { xM: 4, yM: 0.75 },
  microphone: { xM: 4, yM: 3.25 },
  guitar: { xM: 11, yM: 0.75 },
  di: { xM: 11, yM: 3.25 },
  inputVoice: { xM: 5, yM: 9 },
  inputGuitar: { xM: 11, yM: 9 },
  amp: { xM: 8, yM: 7 },
  speakerLeft: { xM: 2, yM: 5 },
  speakerRight: { xM: 14, yM: 5 },
} as const;

// Chaîne du critère d'acceptation (D-041), posée et câblée à la souris seule : une voix et son
// micro chant, une guitare et sa boîte de direct passive, deux entrées micro, un ampli 2 canaux,
// deux enceintes passives.
//
// Gestes : 9 poses par glisser-déposer, 7 câbles (deux clics de port et une validation chacun,
// soit 21), une visée (sélection du micro, puis choix de la source : 3). Total : 33.
export async function buildCriterionChain(plateau: Plateau): Promise<CriterionChain> {
  const at = CRITERION_POSITIONS;
  const voice = await plateau.poseSource('sung-voice', at.voice);
  const microphone = await plateau.poseDevice('mic-dynamic-vocal', at.microphone);
  const guitar = await plateau.poseDevice('electric-guitar-passive', at.guitar);
  const di = await plateau.poseDevice('di-passive', at.di);
  const inputVoice = await plateau.poseDevice('input-mic', at.inputVoice);
  const inputGuitar = await plateau.poseDevice('input-mic', at.inputGuitar);
  const amp = await plateau.poseDevice('amp-2ch', at.amp);
  const speakerLeft = await plateau.poseDevice('speaker-passive', at.speakerLeft);
  const speakerRight = await plateau.poseDevice('speaker-passive', at.speakerRight);

  const guitarToDi = await plateau.connect(
    { device: guitar, port: 'out' },
    { device: di, port: 'in' },
  );
  const micToInput = await plateau.connect(
    { device: microphone, port: 'out' },
    { device: inputVoice, port: 'in' },
  );
  const diToInput = await plateau.connect(
    { device: di, port: 'out' },
    { device: inputGuitar, port: 'in' },
  );
  const inputVoiceToAmp = await plateau.connect(
    { device: inputVoice, port: 'out' },
    { device: amp, port: 'in-1' },
  );
  const inputGuitarToAmp = await plateau.connect(
    { device: inputGuitar, port: 'out' },
    { device: amp, port: 'in-2' },
  );
  const ampToLeft = await plateau.connect(
    { device: amp, port: 'out-1' },
    { device: speakerLeft, port: 'in' },
  );
  const ampToRight = await plateau.connect(
    { device: amp, port: 'out-2' },
    { device: speakerRight, port: 'in' },
  );

  await plateau.aim(microphone, voice);

  return {
    voice,
    microphone,
    guitar,
    di,
    inputVoice,
    inputGuitar,
    amp,
    speakerLeft,
    speakerRight,
    cables: {
      guitarToDi,
      micToInput,
      diToInput,
      inputVoiceToAmp,
      inputGuitarToAmp,
      ampToLeft,
      ampToRight,
    },
  };
}

// Réglages de la chaîne du critère (contrat, partie 7.5) : voix au niveau fort, visée à 0,05 m,
// gain de 29,6 dB sur l'entrée de la voix et de 36,4 dB sur celle de la guitare. La guitare garde
// son niveau moyen et les atténuateurs de l'ampli leur 0 dB, valeurs par défaut du catalogue.
export const CRITERION_SETTINGS = {
  voiceEffort: 'high',
  aimDistanceM: 0.05,
  voiceGainDb: 29.6,
  guitarGainDb: 36.4,
} as const;

export async function tuneCriterionChain(plateau: Plateau, chain: CriterionChain): Promise<void> {
  const { page } = plateau;
  await plateau.selectSource(chain.voice);
  await plateau.choose(page.getByTestId('inspector-effort'), CRITERION_SETTINGS.voiceEffort);
  await expect(plateau.source(chain.voice)).toHaveAttribute(
    'data-effort',
    CRITERION_SETTINGS.voiceEffort,
  );

  await plateau.selectDevice(chain.microphone);
  await plateau.setNumber(
    page.getByTestId('inspector-aim-distance'),
    CRITERION_SETTINGS.aimDistanceM,
  );
  await expect
    .poll(() => plateau.stored((document) => document.installation.placements[0]?.distanceM))
    .toBe(CRITERION_SETTINGS.aimDistanceM);

  await plateau.selectDevice(chain.inputVoice);
  await plateau.setNumber(plateau.param('gain'), CRITERION_SETTINGS.voiceGainDb);
  await plateau.selectDevice(chain.inputGuitar);
  await plateau.setNumber(plateau.param('gain'), CRITERION_SETTINGS.guitarGainDb);
  await expect
    .poll(() =>
      plateau.stored((document) =>
        document.installation.devices
          .filter((device) => device.def === 'input-mic')
          .map((device) => device.params.gain),
      ),
    )
    .toEqual([CRITERION_SETTINGS.voiceGainDb, CRITERION_SETTINGS.guitarGainDb]);
}

// Niveaux de crête attendus de la chaîne réglée, calculés à la main avec les formules du lot L1
// (loi en 1/r, sensibilité, pont diviseur, gain) et les valeurs validées (D-030, D-040, D-042).
//
// Voix chantée forte : 84 dB SPL moyens à 1 m, facteur de crête de 14 dB, soit 98 dB SPL de crête.
//   À 0,05 m : 98 + 20 log(1 / 0,05) = 98 + 26,02 = 124,02 dB SPL.
//   Pression : 10^((124,02 - 94) / 20) = 31,70 Pa.
//   Micro chant, 1,85 mV/Pa : 31,70 × 1,85 = 58,64 mV, soit 20 log(0,05864 / 0,775) = -22,42 dBu
//   à vide.
//   Sortie de 300 Ω chargée par 2 kΩ : 20 log(2000 / 2300) = -1,21 dB, soit -23,64 dBu.
//   Gain de 29,6 dB : +5,96 dBu en sortie de l'entrée micro, à vide.
//   Entrée de l'ampli, 20 kΩ sur 100 Ω : 20 log(20000 / 20100) = -0,043 dB, soit +5,92 dBu.
//   Ampli, +32 dB : +37,92 dBu à vide ; enceinte de 8 Ω sur 0,04 Ω : 20 log(8 / 8,04) = -0,043 dB.
//   Bornes de l'enceinte : +37,88 dBu (limite de l'ampli : +38,2 dBu, pas d'écrêtage).
//
// Guitare passive au niveau moyen : -20 dBu moyens, facteur de crête de 10 dB, soit -10 dBu de
//   crête à vide, sous 10 kΩ.
//   Boîte de direct passive, rapport 10:1 : les 2 kΩ de l'entrée micro valent 2000 × 10² = 200 kΩ
//   au primaire ; pont : 20 log(200 / 210) = -0,42 dB, soit -10,42 dBu à l'entrée de la boîte.
//   Rapport de 10 : -20 dB, soit -30,42 dBu à l'entrée micro.
//   Gain de 36,4 dB : +5,98 dBu ; puis -0,043 + 32 - 0,043 : +37,89 dBu aux bornes de l'enceinte.
export const CRITERION_PEAKS_DBU = {
  microphoneOut: -23.64,
  speakerLeft: 37.88,
  speakerRight: 37.89,
} as const;

// Gain de l'entrée de la voix qui fait écrêter l'ampli (contrat, partie 7.5) :
// -23,64 + 33 - 0,043 + 32 = +41,3 dBu demandés en sortie, pour +38,2 dBu possibles.
export const CLIPPING_VOICE_GAIN_DB = 33;
