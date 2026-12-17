// Câblage et choix du câble (PRD, section 9 ; contrat du lot L2, parties 2.5 et 4.3).
//
// « Câbler : cliquer un port, puis le port de destination ; ou glisser d'un port à l'autre. Échap
// ou un clic dans le vide annule. Le choix du câble s'ouvre alors, avec le premier câble qui
// convient et sa longueur suggérée déjà choisis : Entrée ou "Poser le câble" valide. »
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { EMPTY_SPOT, openPlateau } from './support/plateau';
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
    await expect(page.getByTestId('cable-option-xlr3-mf')).toHaveAttribute(
      'data-selected',
      'true',
    );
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
    await page.keyboard.press('Enter');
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
    await expect(page.getByTestId('cable-option-xlr3-mf')).toHaveAttribute(
      'data-selected',
      'true',
    );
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
