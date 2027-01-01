// Critère d'acceptation du lot L2 (PRD, section 11) : « une chaîne micro, DI, ampli, enceinte se
// câble à la souris en moins de 2 min ».
//
// Chaîne retenue avec Hervé (D-041) : un micro chant devant une voix, une guitare avec sa boîte de
// direct passive, deux entrées micro génériques, un ampli 2 canaux, deux enceintes passives, sur le
// plan « Petite salle ». Contrat du lot, partie 5, point 3 : « À la fin : signal présent aux bornes
// des deux enceintes, aucun défaut. Le parcours compte les gestes : au plus 60 clics ou glisser. »
// La durée humaine est mesurée par Hervé à la livraison.
import { expect, test } from '@playwright/test';
import {
  CLIPPING_VOICE_GAIN_DB,
  CRITERION_PEAKS_DBU,
  CRITERION_POSITIONS,
  MAX_GESTURES,
  PLAN,
  STATUS_WORDS,
  buildCriterionChain,
  openPlateau,
  tuneCriterionChain,
} from './support/plateau';

// La chaîne compte 33 gestes de souris, joués un à un : ces parcours sont plus longs que les autres.
test.describe.configure({ timeout: 90_000 });

// Ports de la chaîne du critère, comptés dans le catalogue (contrat, partie 7.1) :
//   micro chant                  1  (out)
//   guitare électrique passive   1  (out)
//   boîte de direct passive      2  (in, out)
//   deux entrées micro           4  (in et out, deux fois)
//   ampli 2 canaux               4  (in-1, in-2, out-1, out-2)
//   deux enceintes passives      2  (in, deux fois)
//   total : 1 + 1 + 2 + 4 + 4 + 2 = 14
const CRITERION_PORTS = 14;

test.describe('critère du lot L2 : la chaîne se câble à la souris seule', () => {
  test('la chaîne de D-041 est posée et câblée en 60 gestes au plus : signal aux bornes des deux enceintes, aucun défaut', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const plateau = await openPlateau(page);
    await expect(plateau.plan).toHaveAttribute('data-plan', PLAN.id);
    const chain = await buildCriterionChain(plateau);

    // Signal présent aux bornes des deux enceintes. Un port d'enceinte n'est jamais « trop
    // faible » (contrat, partie 2.7) : présent et sans écrêtage, il est « correct ».
    await plateau.expectStatus({ device: chain.speakerLeft, port: 'in' }, 'ok');
    await plateau.expectStatus({ device: chain.speakerRight, port: 'in' }, 'ok');

    // Aucun défaut, sur aucun port du plateau, tous avec un attribut « data-faults » vide.
    await expect
      .poll(async () => Object.values(await plateau.marksByPort('data-faults')))
      .toEqual(Array.from({ length: CRITERION_PORTS }, () => ''));

    // Tout est sur le plateau : 8 appareils, 1 source, 7 câbles, 1 visée.
    expect(await plateau.objectIds('device')).toHaveLength(8);
    expect(await plateau.objectIds('source')).toHaveLength(1);
    expect(await plateau.objectIds('cable')).toHaveLength(7);
    await expect(page.getByTestId(`aim-${chain.microphone}`)).toBeVisible();

    // Le parcours n'a employé que la souris, et compte ses gestes.
    expect(plateau.gestures).toBeGreaterThan(0);
    expect(plateau.gestures).toBeLessThanOrEqual(MAX_GESTURES);
    expect(pageErrors).toEqual([]);
  });

  test('chaque objet de la chaîne est là où il a été lâché, sur le plan « small-venue »', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const chain = await buildCriterionChain(plateau);

    await expect
      .poll(() =>
        plateau.stored((document) => ({
          plan: document.plan,
          voice: document.layout.sources[chain.voice],
          microphone: document.layout.devices[chain.microphone]?.main,
          guitar: document.layout.devices[chain.guitar]?.main,
          di: document.layout.devices[chain.di]?.main,
          inputVoice: document.layout.devices[chain.inputVoice]?.main,
          inputGuitar: document.layout.devices[chain.inputGuitar]?.main,
          amp: document.layout.devices[chain.amp]?.main,
          speakerLeft: document.layout.devices[chain.speakerLeft]?.main,
          speakerRight: document.layout.devices[chain.speakerRight]?.main,
        })),
      )
      .toEqual({ plan: PLAN.id, ...CRITERION_POSITIONS });
  });

  test('les câbles proposés sont ceux du contrat : modèle et plus courte longueur qui convient', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const chain = await buildCriterionChain(plateau);

    // Longueurs : voir le calcul des distances dans support/plateau.ts (CRITERION_POSITIONS).
    // Entre deux embases speakON 4 points, le premier câble du catalogue qui convient est le câble
    // 2 points, dont la fiche entre dans l'embase 4 points (contrat, parties 2.5 et 7.2).
    const expected: [string, string, string][] = [
      [chain.cables.guitarToDi, 'jack635-ts', '3'],
      [chain.cables.micToInput, 'xlr3-mf', '10'],
      [chain.cables.diToInput, 'xlr3-mf', '10'],
      [chain.cables.inputVoiceToAmp, 'xlr3-mf', '5'],
      [chain.cables.inputGuitarToAmp, 'xlr3-mf', '5'],
      [chain.cables.ampToLeft, 'speakon-nl2', '10'],
      [chain.cables.ampToRight, 'speakon-nl2', '10'],
    ];
    for (const [cable, def, lengthM] of expected) {
      await expect(plateau.cable(cable)).toHaveAttribute('data-def', def);
      await expect(plateau.cable(cable)).toHaveAttribute('data-length', lengthM);
    }
  });
});

// Valeurs attendues de la chaîne du critère (contrat, partie 7.5). Les réglages se font ici au
// clavier, dans l'inspecteur : ce n'est plus le parcours « à la souris seule ».
test.describe('chaîne du critère réglée (contrat, partie 7.5)', () => {
  test('état « correct » sur les deux enceintes, aucun défaut, aucun avertissement', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const chain = await buildCriterionChain(plateau);
    await tuneCriterionChain(plateau, chain);

    await plateau.expectStatus({ device: chain.speakerLeft, port: 'in' }, 'ok');
    await plateau.expectStatus({ device: chain.speakerRight, port: 'in' }, 'ok');
    // Les sorties des entrées micro sont dans la fenêtre cible (0 à +9 dBu) : « correct ».
    await plateau.expectStatus({ device: chain.inputVoice, port: 'out' }, 'ok');
    await plateau.expectStatus({ device: chain.inputGuitar, port: 'out' }, 'ok');
    await plateau.expectStatus({ device: chain.amp, port: 'out-1' }, 'ok');
    await plateau.expectStatus({ device: chain.amp, port: 'out-2' }, 'ok');

    await expect
      .poll(async () => Object.values(await plateau.marksByPort('data-faults')))
      .toEqual(Array.from({ length: CRITERION_PORTS }, () => ''));
    await expect
      .poll(async () => Object.values(await plateau.marksByPort('data-warnings')))
      .toEqual(Array.from({ length: CRITERION_PORTS }, () => ''));
  });

  test("l'inspecteur donne la crête aux bornes de chaque enceinte, à 0,1 dB du calcul à la main", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const chain = await buildCriterionChain(plateau);
    await tuneCriterionChain(plateau, chain);

    // Calcul détaillé dans support/plateau.ts (CRITERION_PEAKS_DBU) : +37,88 dBu et +37,89 dBu.
    await plateau.selectDevice(chain.speakerLeft);
    const left = page.getByTestId('inspector-port-in');
    await expect(left).toContainText(STATUS_WORDS.ok);
    await plateau.expectLevel(left, CRITERION_PEAKS_DBU.speakerLeft, 'dBu');

    await plateau.selectDevice(chain.speakerRight);
    const right = page.getByTestId('inspector-port-in');
    await expect(right).toContainText(STATUS_WORDS.ok);
    await plateau.expectLevel(right, CRITERION_PEAKS_DBU.speakerRight, 'dBu');

    // Sortie du micro : -23,64 dBu.
    await plateau.selectDevice(chain.microphone);
    await plateau.expectLevel(
      page.getByTestId('inspector-port-out'),
      CRITERION_PEAKS_DBU.microphoneOut,
      'dBu',
    );
  });

  test("avec 33 dB de gain sur l'entrée de la voix, la sortie 1 de l'ampli sature", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const chain = await buildCriterionChain(plateau);
    await tuneCriterionChain(plateau, chain);
    await plateau.expectStatus({ device: chain.amp, port: 'out-1' }, 'ok');

    await plateau.selectDevice(chain.inputVoice);
    await plateau.setNumber(plateau.param('gain'), CLIPPING_VOICE_GAIN_DB);

    // +41,3 dBu demandés pour +38,2 dBu possibles : écrêtage sur la sortie 1, pas sur la sortie 2.
    await plateau.expectStatus({ device: chain.amp, port: 'out-1' }, 'clipping');
    await plateau.expectStatus({ device: chain.amp, port: 'out-2' }, 'ok');

    await plateau.selectDevice(chain.amp);
    await expect(page.getByTestId('inspector-port-out-1')).toContainText(STATUS_WORDS.clipping);
    await expect(page.getByTestId('inspector-port-out-2')).toContainText(STATUS_WORDS.ok);
  });
});
