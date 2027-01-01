// Câblage et choix du câble (PRD, section 9 ; contrat du lot L2, parties 2.5 et 4.3).
//
// « Câbler : cliquer un port, puis le port de destination ; ou glisser d'un port à l'autre. Échap
// ou un clic dans le vide annule. Le choix du câble s'ouvre alors, avec le premier câble qui
// convient et sa longueur suggérée déjà choisis : Entrée ou "Poser le câble" valide. »
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  releaseEngineWorker,
  sentToEngineWorker,
  setEngineWorkerMode,
  watchEngineWorker,
} from './support/engine-worker';
import { EMPTY_SPOT, focusedTestId, openPlateau, tabTo } from './support/plateau';
import type { Plateau, PortRef } from './support/plateau';

// Longueurs du câble XLR 3 points, en mètres (contrat, partie 7.2).
const XLR_LENGTHS = [1, 2.5, 5, 10, 15, 20, 30] as const;

interface Pair {
  microphone: PortRef;
  input: PortRef;
}

// Un micro en (4 ; 3) et une entrée micro en (9 ; 3) : 5 m exactement en ligne droite.
// Un câble convient si sa longueur est supérieure ou égale à la distance (contrat, partie 2.4) :
// 1 m et 2,5 m sont trop courts, 5 m est la plus courte longueur qui convient.
async function poseMicAndInput(plateau: Plateau): Promise<Pair> {
  const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
  const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
  return {
    microphone: { device: microphone, port: 'out' },
    input: { device: input, port: 'in' },
  };
}

function lengthButton(page: Page, lengthM: number) {
  return page.getByTestId(`cable-length-${lengthM}`);
}

test.describe('choix du câble', () => {
  test('cliquer un port puis un autre ouvre le choix, câble et longueur déjà choisis', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);

    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-option-xlr3-mf')).toBeVisible();
    await expect(page.getByTestId('cable-option-xlr3-mf')).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('cable-option-xlr3-mf')).toContainText('Câble XLR 3 points');
    // Toutes les longueurs du câble sont montrées ; une seule est choisie : 5 m.
    for (const lengthM of XLR_LENGTHS) {
      await expect(lengthButton(page, lengthM)).toBeVisible();
      if (lengthM === 5) {
        await expect(lengthButton(page, lengthM)).toHaveAttribute('data-selected', 'true');
      } else {
        await expect(lengthButton(page, lengthM)).not.toHaveAttribute('data-selected', 'true');
      }
    }
    await expect(page.getByTestId('cable-confirm')).toHaveAccessibleName(/Poser le câble/);
    await expect(page.getByTestId('cable-cancel')).toBeVisible();
    // Rien n'est encore posé.
    expect(await plateau.objectIds('cable')).toEqual([]);
  });

  test('les longueurs trop courtes ne se choisissent pas, les autres oui', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await expect(plateau.chooser).toBeVisible();
    for (const lengthM of XLR_LENGTHS) {
      if (lengthM < 5) {
        await expect(lengthButton(page, lengthM), `${lengthM} m`).toBeDisabled();
      } else {
        await expect(lengthButton(page, lengthM), `${lengthM} m`).toBeEnabled();
      }
    }
  });

  test('un câble qui se branche dans les deux sens n’est proposé qu’une fois', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await expect(plateau.chooser).toBeVisible();
    // Entre une embase XLR mâle et une embase XLR femelle, seul le câble XLR convient.
    await expect(page.locator('[data-testid^="cable-option-"]')).toHaveCount(1);
  });

  test('Entrée valide le choix proposé', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await expect(plateau.chooser).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(plateau.chooser).toBeHidden();
    // Troisième objet du document : « c3 ».
    await expect(plateau.cable('c3')).toBeVisible();
    await expect(plateau.cable('c3')).toHaveAttribute('data-def', 'xlr3-mf');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '5');
    await expect(plateau.port(microphone)).toHaveAttribute('data-occupied', 'true');
    await expect(plateau.port(input)).toHaveAttribute('data-occupied', 'true');
    await expect(page.getByTestId('cable-pending')).toBeHidden();
  });

  test('« Poser le câble » valide aussi', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await plateau.click(page.getByTestId('cable-confirm'));
    await expect(plateau.chooser).toBeHidden();
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '5');
  });

  test("les extrémités du câble suivent sa description, quel que soit l'ordre des clics", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    // De l'entrée vers le micro, à rebours du signal.
    const cable = await plateau.connect(input, microphone);
    // Câble XLR : extrémité 0 femelle, extrémité 1 mâle (lot L1). La fiche femelle va sur l'embase
    // mâle du micro, la fiche mâle sur l'embase femelle de l'entrée (contrat, partie 2.3).
    await expect
      .poll(() =>
        plateau.stored((document) => document.installation.cables.find((c) => c.id === cable)),
      )
      .toEqual({ id: cable, def: 'xlr3-mf', lengthM: 5, ends: [microphone, input] });
  });

  test('une autre longueur se choisit avant de valider', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    const cable = await plateau.connect(microphone, input, { lengthM: 10 });
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '10');
    await expect
      .poll(() => plateau.stored((document) => document.installation.cables[0]?.lengthM))
      .toBe(10);
  });

  test('une longueur à virgule : 2,5 m entre deux appareils à 2 m', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 6, yM: 3 });
    await plateau.link({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    // 2 m à couvrir : 1 m est trop court, 2,5 m est proposé.
    await expect(lengthButton(page, 2.5)).toHaveAttribute('data-selected', 'true');
    await expect(lengthButton(page, 2.5)).toContainText('2,5');
    await page.keyboard.press('Enter');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '2.5');
  });

  test('quand plusieurs câbles conviennent, ils suivent le catalogue et un autre se choisit', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 4, yM: 6 });
    const speaker = await plateau.poseDevice('speaker-passive', { xM: 8, yM: 6 });
    const out: PortRef = { device: amp, port: 'out-1' };
    const speakerIn: PortRef = { device: speaker, port: 'in' };

    await plateau.link(out, speakerIn);
    await expect(plateau.chooser).toBeVisible();
    // Deux embases speakON 4 points : le câble 2 points convient (sa fiche entre dans l'embase
    // 4 points) et vient avant le câble 4 points dans le catalogue (contrat, partie 7.2).
    const options = page.locator('[data-testid^="cable-option-"]');
    await expect(options).toHaveCount(2);
    expect(
      await options.evaluateAll((elements) => elements.map((e) => e.getAttribute('data-testid'))),
    ).toEqual(['cable-option-speakon-nl2', 'cable-option-speakon-nl4']);
    await expect(page.getByTestId('cable-option-speakon-nl2')).toHaveAttribute(
      'data-selected',
      'true',
    );
    // 4 m à couvrir. Câble 2 points : 1,5 ; 3 ; 5 ; 10 ; 15 ; 20 m, donc 5 m.
    await expect(lengthButton(page, 5)).toHaveAttribute('data-selected', 'true');

    await plateau.click(page.getByTestId('cable-option-speakon-nl4'));
    await expect(page.getByTestId('cable-option-speakon-nl4')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(page.getByTestId('cable-option-speakon-nl2')).not.toHaveAttribute(
      'data-selected',
      'true',
    );
    // Câble 4 points : 5 ; 10 ; 15 ; 20 m, donc 5 m aussi ; il n'a ni 1,5 m ni 3 m.
    await expect(lengthButton(page, 5)).toHaveAttribute('data-selected', 'true');
    await expect(lengthButton(page, 3)).toHaveCount(0);
    // Le clic a donné le focus à l'option : Entrée agirait sur elle, sans poser le câble (contrat,
    // partie 9.3, point 21). La pose passe donc par « Poser le câble ».
    await plateau.click(page.getByTestId('cable-confirm'));
    await expect(plateau.cable('c3')).toHaveAttribute('data-def', 'speakon-nl4');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '5');
  });

  test('« Annuler » ferme le choix sans rien poser', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await expect(plateau.chooser).toBeVisible();
    await plateau.click(page.getByTestId('cable-cancel'));
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(microphone)).toHaveAttribute('data-occupied', 'false');
  });

  test('Échap ferme le choix sans rien poser', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input);
    await expect(plateau.chooser).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
    // Le câblage reprend ensuite normalement.
    const cable = await plateau.connect(microphone, input);
    await expect(plateau.cable(cable)).toBeVisible();
  });
});

test.describe('câble en cours de pose', () => {
  test('après le premier clic, le câble en cours suit le pointeur', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone } = await poseMicAndInput(plateau);
    await plateau.click(plateau.port(microphone));
    const first = await plateau.screenPoint({ xM: 6, yM: 6 });
    await page.mouse.move(first.x, first.y, { steps: 4 });
    const pending = page.getByTestId('cable-pending');
    await expect(pending).toBeVisible();
    const before = await pending.boundingBox();

    const second = await plateau.screenPoint({ xM: 12, yM: 9 });
    await page.mouse.move(second.x, second.y, { steps: 4 });
    // Le tracé s'est allongé jusqu'au pointeur : son rectangle a changé.
    await expect.poll(() => pending.boundingBox()).not.toEqual(before);
    // Pas de choix tant que le second port n'est pas désigné.
    await expect(plateau.chooser).toBeHidden();
  });

  test('Échap annule le câble en cours', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.click(plateau.port(microphone));
    const away = await plateau.screenPoint({ xM: 6, yM: 6 });
    await page.mouse.move(away.x, away.y, { steps: 4 });
    await expect(page.getByTestId('cable-pending')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('cable-pending')).toBeHidden();
    // Le câble est abandonné : un clic sur l'entrée commence un nouveau câble, sans ouvrir le
    // choix.
    await plateau.click(plateau.port(input));
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
  });

  test('un clic dans le vide annule le câble en cours', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.click(plateau.port(microphone));
    await plateau.clickAt(await plateau.screenPoint(EMPTY_SPOT));
    await expect(page.getByTestId('cable-pending')).toBeHidden();
    await expect(plateau.chooser).toBeHidden();

    await plateau.click(plateau.port(input));
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
  });

  test('glisser d’un port à l’autre ouvre le même choix', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone, input } = await poseMicAndInput(plateau);
    await plateau.link(microphone, input, 'drag');
    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-option-xlr3-mf')).toHaveAttribute('data-selected', 'true');
    await expect(lengthButton(page, 5)).toHaveAttribute('data-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '5');
  });

  test('glisser d’un port et lâcher dans le vide ne pose rien', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { microphone } = await poseMicAndInput(plateau);
    await plateau.drag(
      await plateau.center(plateau.port(microphone)),
      await plateau.screenPoint(EMPTY_SPOT),
    );
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
    // Échap remet le câblage à zéro, que le câble soit resté en cours ou non.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('cable-pending')).toBeHidden();
  });
});

// Contrat, partie 9.3, point 21 : « C'est un dialogue modal : à l'ouverture le focus va sur
// cable-confirm ; Tab et Maj + Tab restent dans le dialogue ; à la fermeture le focus revient là
// où il était. Entrée agit sur le bouton qui a le focus (option, longueur, "Poser le câble",
// "Annuler"). Il n'y a pas d'écoute globale de la touche Entrée. Échap ferme. »
test.describe('choix du câble : dialogue modal (contrat, partie 9.3, point 21)', () => {
  // Câble commencé et terminé au clavier : à l'ouverture du choix, le focus était sur le port
  // d'arrivée.
  async function openByKeyboard(page: Page): Promise<{ plateau: Plateau; pair: Pair }> {
    const plateau = await openPlateau(page);
    const pair = await poseMicAndInput(plateau);
    await tabTo(page, `port-${pair.microphone.device}-out`);
    await page.keyboard.press('Enter');
    await tabTo(page, `port-${pair.input.device}-in`);
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeVisible();
    return { plateau, pair };
  }

  async function openByMouse(page: Page): Promise<{ plateau: Plateau; pair: Pair }> {
    const plateau = await openPlateau(page);
    const pair = await poseMicAndInput(plateau);
    await plateau.link(pair.microphone, pair.input);
    await expect(plateau.chooser).toBeVisible();
    return { plateau, pair };
  }

  // Le focus est-il dans le dialogue ?
  async function focusInDialog(page: Page): Promise<boolean> {
    return page.evaluate(() => {
      const active = document.activeElement;
      return (
        active !== null &&
        active !== document.body &&
        active.closest('[data-testid="cable-chooser"], [role="dialog"], dialog') !== null
      );
    });
  }

  test('le choix est un dialogue modal, qui contient ses boutons', async ({ page }) => {
    await openByMouse(page);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('cable-confirm')).toBeVisible();
    await expect(dialog.getByTestId('cable-cancel')).toBeVisible();
    await expect(dialog.getByTestId('cable-option-xlr3-mf')).toBeVisible();
    // Modal : dialogue ouvert comme tel par le navigateur, ou déclaré par aria-modal.
    expect(
      await dialog.evaluate(
        (element) => element.matches(':modal') || element.getAttribute('aria-modal') === 'true',
      ),
    ).toBe(true);
    // Il a un nom accessible.
    await expect(dialog).toHaveAccessibleName(/\S/);
  });

  for (const [how, open] of [
    ['à la souris', openByMouse],
    ['au clavier', openByKeyboard],
  ] as const) {
    test(`ouvert ${how}, le choix donne le focus à « Poser le câble »`, async ({ page }) => {
      await open(page);
      await expect(page.getByTestId('cable-confirm')).toBeFocused();
    });
  }

  for (const key of ['Tab', 'Shift+Tab'] as const) {
    test(`${key} reste dans le dialogue et en fait le tour`, async ({ page }) => {
      await openByKeyboard(page);
      const stops: string[] = [];
      // Le dialogue compte au plus 9 boutons (1 option, 7 longueurs dont 2 inactives, 2 boutons) :
      // 24 appuis en font plus de deux tours.
      for (let press = 0; press < 24; press += 1) {
        await page.keyboard.press(key);
        expect(await focusInDialog(page), `appui ${press + 1} sur ${key}`).toBe(true);
        stops.push((await focusedTestId(page)) ?? '');
      }
      // 5 m à couvrir : 1 m et 2,5 m sont inactifs, les autres longueurs se choisissent.
      for (const expected of [
        'cable-confirm',
        'cable-cancel',
        'cable-option-xlr3-mf',
        'cable-length-5',
        'cable-length-10',
        'cable-length-15',
        'cable-length-20',
        'cable-length-30',
      ]) {
        expect(stops, `« ${expected} » s'atteint par ${key}`).toContain(expected);
      }
      expect(stops).not.toContain('cable-length-1');
      expect(stops).not.toContain('cable-length-2.5');
      // Rien d'autre que le dialogue : ni la palette, ni le plan, ni l'inspecteur.
      expect(stops.filter((stop) => !stop.startsWith('cable-'))).toEqual([]);
    });
  }

  test('Échap ferme, et le focus revient sur le port où il était', async ({ page }) => {
    const { plateau, pair } = await openByKeyboard(page);
    await page.keyboard.press('Escape');
    await expect(plateau.chooser).toBeHidden();
    await expect(plateau.port(pair.input)).toBeFocused();
    expect(await plateau.objectIds('cable')).toEqual([]);
  });

  test('Entrée sur « Annuler » annule, et le focus revient sur le port où il était', async ({
    page,
  }) => {
    const { plateau, pair } = await openByKeyboard(page);
    await tabTo(page, 'cable-cancel', 'Tab', 24);
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(pair.input)).toBeFocused();
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
  });

  test('Entrée sur « Poser le câble » pose, et le focus revient sur le port où il était', async ({
    page,
  }) => {
    const { plateau, pair } = await openByKeyboard(page);
    await expect(page.getByTestId('cable-confirm')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeHidden();
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '5');
    await expect(plateau.port(pair.input)).toBeFocused();
  });

  test('Entrée sur une longueur non choisie la choisit, sans poser le câble', async ({ page }) => {
    const { plateau } = await openByKeyboard(page);
    await tabTo(page, 'cable-length-10', 'Tab', 24);
    await page.keyboard.press('Enter');
    await expect(lengthButton(page, 10)).toHaveAttribute('data-selected', 'true');
    await expect(lengthButton(page, 5)).not.toHaveAttribute('data-selected', 'true');
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);
    // Une seconde fois : toujours rien de posé.
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);

    // Le choix est pris en compte à la pose.
    await tabTo(page, 'cable-confirm', 'Tab', 24);
    await page.keyboard.press('Enter');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '10');
  });

  test('Entrée sur une option non choisie la choisit, sans poser le câble', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Ampli et enceinte : deux câbles conviennent, le 2 points est proposé (contrat, 7.2).
    const amp = await plateau.poseDevice('amp-2ch', { xM: 4, yM: 6 });
    const speaker = await plateau.poseDevice('speaker-passive', { xM: 8, yM: 6 });
    await plateau.link({ device: amp, port: 'out-1' }, { device: speaker, port: 'in' });
    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-option-speakon-nl2')).toHaveAttribute(
      'data-selected',
      'true',
    );

    await tabTo(page, 'cable-option-speakon-nl4', 'Tab', 24);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cable-option-speakon-nl4')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(page.getByTestId('cable-option-speakon-nl2')).not.toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);

    await tabTo(page, 'cable-confirm', 'Tab', 24);
    await page.keyboard.press('Enter');
    await expect(plateau.cable('c3')).toHaveAttribute('data-def', 'speakon-nl4');
  });

  // « Il n'y a pas d'écoute globale de la touche Entrée » : une touche Entrée qui n'est pas tapée
  // dans le dialogue ne pose pas le câble. L'événement est fabriqué par le parcours et remis à un
  // élément hors du dialogue ; il remonte jusqu'au document et à la fenêtre, où une écoute globale
  // le recevrait.
  for (const [where, selector] of [
    ['sur un élément de la palette', '[data-testid="palette-item-input-mic"]'],
    ['sur le corps de la page', 'body'],
    ['sur le plan', '[data-testid="plan"]'],
  ] as const) {
    test(`Entrée ${where} ne pose pas le câble`, async ({ page }) => {
      const { plateau, pair } = await openByMouse(page);
      await page.evaluate((target) => {
        const element = document.querySelector(target);
        if (element === null) {
          throw new Error(`élément absent : ${target}`);
        }
        for (const type of ['keydown', 'keypress', 'keyup']) {
          element.dispatchEvent(
            new KeyboardEvent(type, {
              key: 'Enter',
              code: 'Enter',
              bubbles: true,
              cancelable: true,
              composed: true,
            }),
          );
        }
      }, selector);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                resolve();
              });
            });
          }),
      );
      await expect(plateau.chooser).toBeVisible();
      expect(await plateau.objectIds('cable')).toEqual([]);
      expect(await plateau.objectIds('device')).toHaveLength(2);
      await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
    });
  }
});

// Contrat, partie 9.4, point 34 : « La répétition d'une touche Entrée ou Espace maintenue est
// ignorée dans le plan et dans le choix du câble : un appui fait une action. »
//
// Une touche maintenue : le navigateur envoie un premier « keydown », puis d'autres dont le champ
// « repeat » est vrai, et un seul « keyup » au relâchement. Playwright sait le produire pour de
// bon : un second keyboard.down() sur une touche déjà enfoncée part comme une répétition, avec
// l'action par défaut du navigateur (une touche Entrée répétée sur un bouton le clique à chaque
// fois). Un témoin, dans chaque parcours, compte les répétitions que la page a vraiment reçues.
test.describe('touche maintenue (contrat, partie 9.4, point 34)', () => {
  interface SeenKey {
    code: string;
    repeat: boolean;
    trusted: boolean;
  }

  // Note chaque « keydown » d'Entrée ou d'Espace, à l'entrée de la fenêtre, avant tout le reste.
  async function recordKeys(page: Page): Promise<void> {
    await page.evaluate(() => {
      const seen: SeenKey[] = [];
      Reflect.set(window, 'laboSonoKeys', seen);
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.code === 'Enter' || event.code === 'Space') {
            seen.push({ code: event.code, repeat: event.repeat, trusted: event.isTrusted });
          }
        },
        true,
      );
    });
  }

  // Répétitions vraies (du navigateur, « repeat » vrai) reçues par la page pour cette touche.
  async function repeatsSeen(page: Page, code: 'Enter' | 'Space'): Promise<number> {
    const seen = await page.evaluate(
      () => (Reflect.get(window, 'laboSonoKeys') as SeenKey[] | undefined) ?? [],
    );
    return seen.filter((key) => key.code === code && key.repeat && key.trusted).length;
  }

  // La touche est déjà enfoncée : « count » répétitions de plus.
  async function repeatKey(page: Page, key: 'Enter' | 'Space', count: number): Promise<void> {
    for (let index = 0; index < count; index += 1) {
      await page.keyboard.down(key);
    }
  }

  async function twoFrames(page: Page): Promise<void> {
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        }),
    );
  }

  async function listCableRequests(page: Page): Promise<number> {
    return (await sentToEngineWorker(page)).filter((message) => message.type === 'list-cables')
      .length;
  }

  // Un micro et une entrée micro ; le câble est commencé au clavier sur la sortie du micro, et le
  // focus est sur l'entrée de l'entrée micro, le second port.
  async function onSecondPort(page: Page): Promise<{ plateau: Plateau; pair: Pair }> {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const pair = await poseMicAndInput(plateau);
    await tabTo(page, `port-${pair.microphone.device}-out`);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cable-pending')).toBeVisible();
    await tabTo(page, `port-${pair.input.device}-in`);
    await recordKeys(page);
    return { plateau, pair };
  }

  // Le choix du câble ouvert au clavier, le focus sur « Poser le câble ».
  async function inChooser(page: Page): Promise<{ plateau: Plateau; pair: Pair }> {
    const { plateau, pair } = await onSecondPort(page);
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-confirm')).toBeFocused();
    return { plateau, pair };
  }

  async function expectNothingStarted(plateau: Plateau): Promise<void> {
    await expect(plateau.chooser).toBeHidden();
    await expect(plateau.page.getByTestId('cable-pending')).toBeHidden();
    await expect(plateau.toast).toBeHidden();
  }

  test('Entrée maintenue sur le second port : le choix s’ouvre, la répétition ne pose pas le câble', async ({
    page,
  }) => {
    const { plateau, pair } = await onSecondPort(page);
    await page.keyboard.down('Enter');
    // Le dialogue s'ouvre, le focus passe sur « Poser le câble » (point 21) : c'est là que les
    // répétitions arrivent.
    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-confirm')).toBeFocused();
    await repeatKey(page, 'Enter', 3);
    await twoFrames(page);
    expect(await repeatsSeen(page, 'Enter'), 'répétitions reçues par la page').toBe(3);

    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
    await expect(plateau.toast).toBeHidden();
    await page.keyboard.up('Enter');
    await twoFrames(page);
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);

    // Un nouvel appui fait son action : le câble est posé, une fois.
    await page.keyboard.press('Enter');
    await expect.poll(() => plateau.objectIds('cable')).toHaveLength(1);
    await expectNothingStarted(plateau);
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'true');
  });

  // Dans le plan : les répétitions arrivent sur le port, avant que le moteur ait répondu.
  test('Entrée maintenue sur le second port, le moteur n’a pas encore répondu : une seule demande, rien de posé', async ({
    page,
  }) => {
    const { plateau, pair } = await onSecondPort(page);
    const before = await listCableRequests(page);
    await setEngineWorkerMode(page, 'hold');
    await page.keyboard.down('Enter');
    await repeatKey(page, 'Enter', 3);
    await twoFrames(page);
    expect(await repeatsSeen(page, 'Enter'), 'répétitions reçues par la page').toBe(3);
    expect(await listCableRequests(page)).toBe(before + 1);

    await releaseEngineWorker(page);
    await expect(plateau.chooser).toBeVisible();
    await page.keyboard.up('Enter');
    await twoFrames(page);
    expect(await listCableRequests(page)).toBe(before + 1);
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
    await expect(plateau.toast).toBeHidden();
  });

  test('Entrée maintenue sur le premier port : le câble est amorcé une fois, et le reste', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const pair = await poseMicAndInput(plateau);
    await tabTo(page, `port-${pair.microphone.device}-out`);
    await recordKeys(page);
    const pending = page.getByTestId('cable-pending');
    await page.keyboard.down('Enter');
    await expect(pending).toBeVisible();
    // Après chaque répétition : le câble en cours est toujours là, rien d'autre n'a bougé. Une
    // répétition traitée comme un appui le retirerait ou lèverait un refus.
    for (let count = 1; count <= 3; count += 1) {
      await repeatKey(page, 'Enter', 1);
      await twoFrames(page);
      expect(await repeatsSeen(page, 'Enter')).toBe(count);
      await expect(pending, `après ${count} répétition(s)`).toBeVisible();
      await expect(plateau.toast, `après ${count} répétition(s)`).toBeHidden();
      await expect(plateau.chooser).toBeHidden();
    }
    await page.keyboard.up('Enter');
    await twoFrames(page);
    await expect(pending).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(pending).toBeHidden();
  });

  test('Entrée maintenue sur « Poser le câble » : le câble est posé une fois, aucun autre n’est amorcé', async ({
    page,
  }) => {
    const { plateau, pair } = await inChooser(page);
    await page.keyboard.down('Enter');
    await expect.poll(() => plateau.objectIds('cable')).toHaveLength(1);
    await expect(plateau.chooser).toBeHidden();
    // Le focus est revenu sur le port d'arrivée (point 21) : les répétitions y arrivent.
    await expect(plateau.port(pair.input)).toBeFocused();
    for (let count = 1; count <= 2; count += 1) {
      await repeatKey(page, 'Enter', 1);
      await twoFrames(page);
      expect(await repeatsSeen(page, 'Enter')).toBe(count);
      await expectNothingStarted(plateau);
      expect(await plateau.objectIds('cable'), `après ${count} répétition(s)`).toHaveLength(1);
    }
    await page.keyboard.up('Enter');
    await twoFrames(page);
    await expectNothingStarted(plateau);
    expect(await plateau.objectIds('cable')).toHaveLength(1);
  });

  test('Entrée maintenue sur « Annuler » : le choix est fermé, aucun câble n’est amorcé', async ({
    page,
  }) => {
    const { plateau, pair } = await inChooser(page);
    await tabTo(page, 'cable-cancel', 'Tab', 24);
    await page.keyboard.down('Enter');
    await expect(plateau.chooser).toBeHidden();
    await expect(plateau.port(pair.input)).toBeFocused();
    for (let count = 1; count <= 2; count += 1) {
      await repeatKey(page, 'Enter', 1);
      await twoFrames(page);
      expect(await repeatsSeen(page, 'Enter')).toBe(count);
      await expectNothingStarted(plateau);
    }
    await page.keyboard.up('Enter');
    await twoFrames(page);
    await expectNothingStarted(plateau);
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
  });

  // Espace agit aussi sur un port (contrat, partie 4.4 : « Entrée ou Espace sur un port :
  // commencer ou terminer un câble ») et sur un bouton du dialogue.
  test('Espace maintenue sur le second port : le choix s’ouvre une fois, rien n’est posé', async ({
    page,
  }) => {
    const { plateau, pair } = await onSecondPort(page);
    const before = await listCableRequests(page);
    await page.keyboard.down('Space');
    await repeatKey(page, 'Space', 3);
    await page.keyboard.up('Space');
    await expect(plateau.chooser).toBeVisible();
    await twoFrames(page);
    expect(await repeatsSeen(page, 'Space'), 'répétitions reçues par la page').toBe(3);
    expect(await listCableRequests(page)).toBe(before + 1);
    await expect(plateau.chooser).toBeVisible();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port(pair.input)).toHaveAttribute('data-occupied', 'false');
    await expect(plateau.toast).toBeHidden();
  });

  test('Espace maintenue sur « Poser le câble » : le câble est posé une fois, aucun autre n’est amorcé', async ({
    page,
  }) => {
    const { plateau } = await inChooser(page);
    await page.keyboard.down('Space');
    await repeatKey(page, 'Space', 3);
    await page.keyboard.up('Space');
    await expect.poll(() => plateau.objectIds('cable')).toHaveLength(1);
    await twoFrames(page);
    expect(await repeatsSeen(page, 'Space'), 'répétitions reçues par la page').toBe(3);
    await expectNothingStarted(plateau);
    expect(await plateau.objectIds('cable')).toHaveLength(1);
  });
});
