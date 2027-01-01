// Captures des lots validés : une archive (D-046).
//
// « Les captures d'un lot validé sont une archive, un parcours ne les réécrit plus. Un parcours d'un
// lot antérieur qui photographie une vue modifiée depuis garde toutes ses assertions, mais écrit
// son image ailleurs que dans le dossier versionné du lot validé. » Le lot en cours écrit toujours
// dans docs/captures/<lot>/.
//
// Ces contrôles ne touchent pas au navigateur : ils portent sur l'endroit où les parcours écrivent,
// et sur les fichiers de l'archive.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { captureFile, capturesDir, FROZEN_LOTS, pngSize, REPO_DIR } from './support/screen';

// Lots validés par Hervé à ce jour.
const VALIDATED_LOTS = ['L0', 'L1'];
const CURRENT_LOT = 'L2';

// Fichiers de l'archive, tels que validés. La taille de l'image est celle que porte son nom.
const ARCHIVE: Record<string, string[]> = {
  L0: [
    'fenetre-trop-petite-1024x700.png',
    'plateau-clair-1280x720.png',
    'plateau-clair-1920x1080.png',
    'plateau-sombre-1280x720.png',
    'plateau-sombre-1920x1080.png',
  ],
  L1: ['version-locale-plateau-clair-1280x720.png', 'version-locale-plateau-clair-1920x1080.png'],
};

// Vrai si « file » est dans le dossier « dir », à n'importe quelle profondeur.
function isInside(file: string, dir: string): boolean {
  const relative = path.relative(dir, file);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

test.describe('captures des lots validés : une archive (D-046)', () => {
  test('les lots validés sont gelés, le lot en cours ne l’est pas', () => {
    expect([...FROZEN_LOTS].sort()).toEqual(VALIDATED_LOTS);
    expect(FROZEN_LOTS).not.toContain(CURRENT_LOT);
  });

  for (const lot of VALIDATED_LOTS) {
    test(`un parcours du lot ${lot} écrit sa capture hors de docs/captures`, () => {
      const testInfo = test.info();
      const file = captureFile(testInfo, lot, 'essai.png');
      expect(path.basename(file)).toBe('essai.png');
      expect(isInside(file, path.join(REPO_DIR, 'docs'))).toBe(false);
      // Elle va dans le dossier de sortie de Playwright, qui n'est pas versionné, sous le nom du
      // lot : deux lots qui donnent le même nom à une image ne s'écrasent pas.
      expect(isInside(file, testInfo.project.outputDir)).toBe(true);
      expect(path.basename(path.dirname(file))).toBe(lot);
      expect(existsSync(path.dirname(file))).toBe(true);
    });

    test(`l’archive du lot ${lot} est en place, chaque image à la taille que porte son nom`, () => {
      const expected = ARCHIVE[lot] ?? [];
      expect(readdirSync(capturesDir(lot)).sort()).toEqual(expected);
      for (const name of expected) {
        const match = /-(\d+)x(\d+)\.png$/.exec(name);
        expect(match, name).not.toBeNull();
        expect(pngSize(readFileSync(path.join(capturesDir(lot), name))), name).toEqual({
          width: Number(match?.[1]),
          height: Number(match?.[2]),
        });
      }
    });
  }

  test('un parcours du lot en cours écrit sa capture dans docs/captures/<lot>/', () => {
    expect(captureFile(test.info(), CURRENT_LOT, 'essai.png')).toBe(
      path.join(REPO_DIR, 'docs/captures', CURRENT_LOT, 'essai.png'),
    );
  });
});
