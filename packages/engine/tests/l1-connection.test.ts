// Tests d'acceptation du lot L1 : règle de branchement (contrat du lot L1, parties 2.7 et 2.8 ;
// PRD, section 4, « Règle de branchement »).
//
// « Le moteur refuse ce qui est mécaniquement impossible et accepte tout le reste, quel que soit
// le sens des ports. Une extrémité de câble entre dans un port si le port est libre, si les genres
// sont opposés (ou absents) et si les connecteurs sont compatibles : identiques, ou l'une des
// paires » de la matrice.
//
// Les catalogues sont construits ici : ils ne dépendent pas du paquet de contenu.
import { describe, expect, it } from 'vitest';
import { CONNECTION_REFUSALS, checkConnection } from '@labo-sono/engine';
import type {
  CableDef,
  CableEnd,
  CableInstance,
  Catalog,
  ConnectionCheck,
  Connector,
  ConnectorGender,
  EquipmentDef,
  Installation,
  PortDef,
  PortDirection,
  SignalKind,
} from '@labo-sono/engine';
import {
  ENGLISH_WORDS,
  SETTINGS,
  deepFreeze,
  device,
  installationOf,
  ref,
} from './support/l1-fixtures';

// Les 14 connecteurs du contrat (partie 2.1), écrits ici en dur : la matrice ne dépend pas de la
// liste exportée par le moteur.
const ALL_CONNECTORS: Connector[] = [
  'xlr3',
  'jack635-trs',
  'jack635-ts',
  'minijack35',
  'rca',
  'speakon-nl2',
  'speakon-nl4',
  'rj45',
  'ethercon',
  'bnc',
  'multipin',
  'usb-a',
  'usb-b',
  'usb-c',
];

// Matrice du contrat (partie 2.7), ligne par ligne : fiche du câble, embase du port, admis.
const MATRIX: { plug: Connector; socket: Connector; allowed: boolean; why: string }[] = [
  {
    plug: 'jack635-ts',
    socket: 'jack635-trs',
    allowed: true,
    why: 'même diamètre ; la liaison devient asymétrique',
  },
  {
    plug: 'jack635-trs',
    socket: 'jack635-ts',
    allowed: true,
    why: 'même diamètre ; la liaison devient asymétrique',
  },
  {
    plug: 'speakon-nl2',
    socket: 'speakon-nl4',
    allowed: true,
    why: "la fiche 2 points entre dans l'embase 4 points",
  },
  {
    plug: 'speakon-nl4',
    socket: 'speakon-nl2',
    allowed: false,
    why: "la fiche 4 points n'entre pas dans l'embase 2 points",
  },
  {
    plug: 'rj45',
    socket: 'ethercon',
    allowed: true,
    why: "la fiche nue entre dans l'embase renforcée",
  },
  {
    plug: 'ethercon',
    socket: 'rj45',
    allowed: false,
    why: "la coque de la fiche n'entre pas dans une embase simple",
  },
];

interface PortSpec {
  id: string;
  connector: Connector;
  gender?: ConnectorGender;
  direction?: PortDirection;
  signal?: SignalKind;
}

// Appareil réduit à ses embases : la règle de branchement ne regarde que le connecteur et le genre.
function panel(id: string, ports: PortSpec[]): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Platine de test ${id}`,
    ports: ports.map((spec): PortDef => {
      const port: PortDef = {
        id: spec.id,
        label: spec.id,
        connector: spec.connector,
        direction: spec.direction ?? 'in',
        signal: spec.signal ?? 'line',
      };
      if (spec.gender !== undefined) {
        port.gender = spec.gender;
      }
      return port;
    }),
    params: [],
    behavior: 'test-panel',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Lot L2 (contrat du lot L2, partie 2.2) : un câble porte la liste de ses longueurs (les câbles de
// ces tests mesurent 2 m) et le catalogue porte « plans ». checkConnection ne lit ni l'un ni
// l'autre.
function cableDef(id: string, first: CableEnd, second: CableEnd): CableDef {
  return {
    id,
    label: `Câble de test ${id}`,
    ends: [first, second],
    balanced: true,
    lengthsM: [2],
  };
}

function catalogOf(equipment: EquipmentDef[], cables: CableDef[]): Catalog {
  return { equipment, cables, sourceProfiles: [], settings: SETTINGS, plans: [] };
}

function cableBetween(id: string, def: string, first: string, second: string): CableInstance {
  return { id, def, lengthM: 2, ends: [ref(first), ref(second)] };
}

function expectAccepted(result: ConnectionCheck): void {
  expect(result, JSON.stringify(result)).toEqual({ ok: true });
}

function expectRefused(result: ConnectionCheck, reason: string): void {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  if (result.ok) {
    throw new Error('un refus est attendu');
  }
  expect(result.reason).toBe(reason);
  expect(CONNECTION_REFUSALS).toContain(result.reason);
  expect(Object.keys(result).sort()).toEqual(['message', 'ok', 'reason']);
  // Message en français, non vide.
  expect(typeof result.message).toBe('string');
  expect(result.message.trim().length).toBeGreaterThan(0);
  expect(result.message).not.toMatch(ENGLISH_WORDS);
}

// Essai d'une fiche dans une embase, sans genre : un câble dont les deux extrémités portent la
// fiche « plug » ; l'extrémité 0 va dans une embase « socket », l'extrémité 1 dans une embase
// identique à la fiche (toujours admise). Le résultat ne dépend donc que du couple essayé.
function tryPlug(plug: Connector, socket: Connector, endUnderTest: 0 | 1 = 0): ConnectionCheck {
  const catalog = catalogOf(
    [
      panel('socket-panel', [{ id: 'p', connector: socket }]),
      panel('plug-panel', [{ id: 'p', connector: plug }]),
    ],
    [cableDef('lead', { connector: plug }, { connector: plug })],
  );
  const installation = installationOf({
    devices: [device('a', 'socket-panel'), device('b', 'plug-panel')],
  });
  const cable =
    endUnderTest === 0
      ? cableBetween('c1', 'lead', 'a.p', 'b.p')
      : cableBetween('c1', 'lead', 'b.p', 'a.p');
  return checkConnection(catalog, installation, cable);
}

function isAllowedByContract(plug: Connector, socket: Connector): boolean {
  return (
    plug === socket ||
    MATRIX.some((row) => row.allowed && row.plug === plug && row.socket === socket)
  );
}

// Catalogue XLR : une sortie mâle, une entrée femelle, comme sur un micro et une console.
const XLR_CATALOG = catalogOf(
  [
    panel('mic', [
      { id: 'out', connector: 'xlr3', gender: 'male', direction: 'out', signal: 'mic' },
    ]),
    panel('desk', [
      { id: 'in-1', connector: 'xlr3', gender: 'female', direction: 'in', signal: 'mic' },
      { id: 'in-2', connector: 'xlr3', gender: 'female', direction: 'in', signal: 'mic' },
      { id: 'jack-in', connector: 'jack635-trs', direction: 'in', signal: 'line' },
      { id: 'out', connector: 'xlr3', gender: 'male', direction: 'out', signal: 'line' },
    ]),
    panel('amp', [
      { id: 'out', connector: 'xlr3', gender: 'male', direction: 'out', signal: 'speaker' },
    ]),
  ],
  [
    // Extrémité 0 femelle, extrémité 1 mâle.
    cableDef(
      'xlr-fm',
      { connector: 'xlr3', gender: 'female' },
      { connector: 'xlr3', gender: 'male' },
    ),
    cableDef(
      'xlr-ff',
      { connector: 'xlr3', gender: 'female' },
      { connector: 'xlr3', gender: 'female' },
    ),
    cableDef(
      'xlr-mm',
      { connector: 'xlr3', gender: 'male' },
      { connector: 'xlr3', gender: 'male' },
    ),
    // Extrémité 0 XLR femelle, extrémité 1 jack TRS.
    cableDef('xlr-f-trs', { connector: 'xlr3', gender: 'female' }, { connector: 'jack635-trs' }),
  ],
);

function xlrInstallation(cables: CableInstance[] = []): Installation {
  return installationOf({
    devices: [
      device('mic-1', 'mic'),
      device('mic-2', 'mic'),
      device('desk-1', 'desk'),
      device('amp-1', 'amp'),
    ],
    cables,
  });
}

describe('connecteurs identiques', () => {
  it.each(ALL_CONNECTORS)('une fiche %s entre dans une embase %s', (connector) => {
    expectAccepted(tryPlug(connector, connector));
  });
});

describe('matrice de compatibilité (contrat, partie 2.7)', () => {
  it.each(MATRIX)(
    'fiche $plug dans une embase $socket : admis = $allowed ($why)',
    ({ plug, socket, allowed }) => {
      const result = tryPlug(plug, socket);
      if (allowed) {
        expectAccepted(result);
      } else {
        expectRefused(result, 'connector-mismatch');
      }
    },
  );

  it.each(MATRIX)(
    "fiche $plug dans une embase $socket : même réponse quand c'est l'extrémité 1 du câble",
    ({ plug, socket, allowed }) => {
      const result = tryPlug(plug, socket, 1);
      if (allowed) {
        expectAccepted(result);
      } else {
        expectRefused(result, 'connector-mismatch');
      }
    },
  );

  it('la matrice du test reprend les six lignes du contrat : quatre admises, deux refusées', () => {
    expect(MATRIX).toHaveLength(6);
    expect(MATRIX.filter((row) => row.allowed)).toHaveLength(4);
    expect(MATRIX.filter((row) => !row.allowed).map((row) => `${row.plug}>${row.socket}`)).toEqual([
      'speakon-nl4>speakon-nl2',
      'ethercon>rj45',
    ]);
  });

  it('tout autre couple de connecteurs différents est refusé (182 couples essayés)', () => {
    // 14 × 14 = 196 couples ; 14 identiques ; 182 différents, dont 4 admis par la matrice.
    const wrong: string[] = [];
    let tried = 0;
    for (const plug of ALL_CONNECTORS) {
      for (const socket of ALL_CONNECTORS) {
        if (plug === socket) {
          continue;
        }
        tried += 1;
        const result = tryPlug(plug, socket);
        const expected = isAllowedByContract(plug, socket);
        if (result.ok !== expected) {
          wrong.push(
            `${plug} dans ${socket} : ok = ${String(result.ok)}, attendu ${String(expected)}`,
          );
        } else if (!result.ok && result.reason !== 'connector-mismatch') {
          wrong.push(`${plug} dans ${socket} : motif « ${result.reason} »`);
        }
      }
    }
    expect(tried).toBe(182);
    expect(wrong).toEqual([]);
  });

  it("un connecteur XLR n'entre pas dans une embase jack : refus avec un message en français", () => {
    expectRefused(tryPlug('xlr3', 'jack635-trs'), 'connector-mismatch');
  });
});

describe('genres', () => {
  it('une fiche femelle entre dans une embase mâle, une fiche mâle dans une embase femelle', () => {
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-1'),
      ),
    );
  });

  it('une fiche femelle dans une embase femelle est refusée', () => {
    // Câble posé à l'envers : l'extrémité 0 (femelle) arrive sur l'entrée de la console (femelle).
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-fm', 'desk-1.in-1', 'mic-1.out'),
      ),
      'gender-mismatch',
    );
  });

  it('une fiche mâle dans une embase mâle est refusée', () => {
    // Câble mâle-mâle entre un micro (embase mâle) et une entrée (embase femelle).
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-mm', 'mic-1.out', 'desk-1.in-1'),
      ),
      'gender-mismatch',
    );
  });

  it("le refus vaut aussi quand seule l'extrémité 1 est du mauvais genre", () => {
    // Extrémité 0 femelle sur une sortie mâle : correct. Extrémité 1 femelle sur une entrée femelle.
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-ff', 'mic-1.out', 'desk-1.in-1'),
      ),
      'gender-mismatch',
    );
  });

  it('sans genre de part et d’autre (jack), le branchement est accepté', () => {
    expectAccepted(tryPlug('jack635-trs', 'jack635-trs'));
    expectAccepted(tryPlug('speakon-nl4', 'speakon-nl4'));
  });
});

describe('genre absent d’un seul côté (partie 7, point 8)', () => {
  // « Un genre absent d'un côté ne contraint rien. » Platine à trois embases XLR : une sans genre,
  // une mâle, une femelle ; un câble dont les fiches ont un genre, un autre dont elles n'en ont pas.
  const catalog = catalogOf(
    [
      panel('mixed', [
        { id: 'bare-1', connector: 'xlr3' },
        { id: 'bare-2', connector: 'xlr3' },
        { id: 'male', connector: 'xlr3', gender: 'male' },
        { id: 'female', connector: 'xlr3', gender: 'female' },
      ]),
    ],
    [
      cableDef(
        'gendered',
        { connector: 'xlr3', gender: 'female' },
        { connector: 'xlr3', gender: 'male' },
      ),
      cableDef('bare', { connector: 'xlr3' }, { connector: 'xlr3' }),
    ],
  );
  const installation = installationOf({ devices: [device('p', 'mixed')] });

  it('des fiches avec genre entrent dans des embases sans genre, dans les deux sens', () => {
    expectAccepted(
      checkConnection(
        catalog,
        installation,
        cableBetween('c1', 'gendered', 'p.bare-1', 'p.bare-2'),
      ),
    );
    expectAccepted(
      checkConnection(
        catalog,
        installation,
        cableBetween('c1', 'gendered', 'p.bare-2', 'p.bare-1'),
      ),
    );
  });

  it('des fiches sans genre entrent dans une embase mâle comme dans une embase femelle', () => {
    expectAccepted(
      checkConnection(catalog, installation, cableBetween('c1', 'bare', 'p.male', 'p.female')),
    );
    expectAccepted(
      checkConnection(catalog, installation, cableBetween('c1', 'bare', 'p.female', 'p.male')),
    );
  });

  // Le genre connu des deux côtés continue de contraindre l'autre extrémité : fiche mâle (extrémité
  // 1) dans une embase mâle, alors que l'extrémité 0 arrive sur une embase sans genre.
  it("une embase sans genre à une extrémité ne lève pas le refus de l'autre extrémité", () => {
    expectRefused(
      checkConnection(catalog, installation, cableBetween('c1', 'gendered', 'p.bare-1', 'p.male')),
      'gender-mismatch',
    );
  });
});

describe('extrémités du câble', () => {
  it("ends[i] reçoit l'extrémité i de la description : XLR femelle sur le micro, jack sur la console", () => {
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-f-trs', 'mic-1.out', 'desk-1.jack-in'),
      ),
    );
  });

  it('le même câble posé dans l’autre sens est refusé : le jack ne va pas dans le XLR', () => {
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-f-trs', 'desk-1.jack-in', 'mic-1.out'),
      ),
      'connector-mismatch',
    );
  });
});

describe('port occupé', () => {
  const existing = cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-1');

  it('un port déjà pris par un câble refuse un second câble (extrémité 1)', () => {
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation([existing]),
        cableBetween('c2', 'xlr-fm', 'mic-2.out', 'desk-1.in-1'),
      ),
      'port-occupied',
    );
  });

  it('un port déjà pris par un câble refuse un second câble (extrémité 0)', () => {
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation([existing]),
        cableBetween('c2', 'xlr-fm', 'mic-1.out', 'desk-1.in-2'),
      ),
      'port-occupied',
    );
  });

  // Partie 7, point 8 : les deux extrémités d'un câble dans le même port donnent « port-occupied ».
  // Câble jack sans genre et embase de même connecteur : aucun autre motif de refus n'est possible.
  it('les deux extrémités du même câble dans un seul port : refus « port-occupied »', () => {
    const catalog = catalogOf(
      [
        panel('patch', [
          { id: 'a', connector: 'jack635-trs' },
          { id: 'b', connector: 'jack635-trs' },
        ]),
      ],
      [cableDef('trs', { connector: 'jack635-trs' }, { connector: 'jack635-trs' })],
    );
    const installation = installationOf({ devices: [device('p', 'patch')] });
    expectRefused(
      checkConnection(catalog, installation, cableBetween('c1', 'trs', 'p.a', 'p.a')),
      'port-occupied',
    );
    // Le même câble entre deux ports distincts est accepté : le refus tient bien au port unique.
    expectAccepted(checkConnection(catalog, installation, cableBetween('c1', 'trs', 'p.a', 'p.b')));
  });

  it("les autres ports restent libres : autre port du même appareil, même port d'un autre appareil", () => {
    // mic-1.out et desk-1.in-1 sont pris ; mic-2.out (même description que mic-1) et desk-1.in-2
    // (même appareil que desk-1.in-1) ne le sont pas.
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation([existing]),
        cableBetween('c2', 'xlr-fm', 'mic-2.out', 'desk-1.in-2'),
      ),
    );
  });
});

describe('sens des ports et nature du signal : tout le reste est accepté', () => {
  it('une sortie sur une sortie est acceptée (le défaut électrique est signalé par evaluate)', () => {
    // Deux sorties à embase mâle, reliées par un câble femelle-femelle.
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-ff', 'mic-1.out', 'desk-1.out'),
      ),
    );
  });

  it('une entrée sur une entrée est acceptée', () => {
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-mm', 'desk-1.in-1', 'desk-1.in-2'),
      ),
    );
  });

  it("une sortie d'ampli sur une entrée micro est acceptée : la nature du signal ne compte pas", () => {
    expectAccepted(
      checkConnection(
        XLR_CATALOG,
        xlrInstallation(),
        cableBetween('c1', 'xlr-fm', 'amp-1.out', 'desk-1.in-1'),
      ),
    );
  });
});

describe('références inconnues', () => {
  it.each([
    [
      'un câble absent du catalogue',
      cableBetween('c1', 'cable-inexistant', 'mic-1.out', 'desk-1.in-1'),
    ],
    [
      'un appareil absent de l’installation',
      cableBetween('c1', 'xlr-fm', 'fantome.out', 'desk-1.in-1'),
    ],
    [
      'un port absent de la description',
      cableBetween('c1', 'xlr-fm', 'mic-1.sortie-9', 'desk-1.in-1'),
    ],
    [
      'un port absent à la seconde extrémité',
      cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-99'),
    ],
  ])('%s : refus « unknown-reference »', (_what, cable) => {
    expectRefused(checkConnection(XLR_CATALOG, xlrInstallation(), cable), 'unknown-reference');
  });

  it('un appareil dont le modèle est absent du catalogue : refus « unknown-reference »', () => {
    const installation = installationOf({
      devices: [device('mic-1', 'modele-inexistant'), device('desk-1', 'desk')],
    });
    expectRefused(
      checkConnection(
        XLR_CATALOG,
        installation,
        cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-1'),
      ),
      'unknown-reference',
    );
  });
});

describe('fonction pure', () => {
  it('deux appels identiques donnent la même réponse, accord ou refus', () => {
    const accepted = cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-1');
    const refused = cableBetween('c1', 'xlr-mm', 'mic-1.out', 'desk-1.in-1');
    for (const cable of [accepted, refused]) {
      const first = checkConnection(XLR_CATALOG, xlrInstallation(), cable);
      const second = checkConnection(XLR_CATALOG, xlrInstallation(), cable);
      expect(second).toEqual(first);
      expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    }
  });

  it("ne modifie ni le catalogue, ni l'installation, ni le câble (entrées gelées acceptées)", () => {
    const catalog = deepFreeze(structuredClone(XLR_CATALOG));
    const installation = deepFreeze(
      xlrInstallation([cableBetween('c1', 'xlr-fm', 'mic-1.out', 'desk-1.in-1')]),
    );
    const cable = deepFreeze(cableBetween('c2', 'xlr-fm', 'mic-2.out', 'desk-1.in-2'));
    const before = JSON.stringify([catalog, installation, cable]);
    expectAccepted(checkConnection(catalog, installation, cable));
    expect(JSON.stringify([catalog, installation, cable])).toBe(before);
    // Le câble contrôlé n'est pas ajouté à l'installation : c'est l'interface qui le fait.
    expect(installation.cables).toHaveLength(1);
  });

  it('la réponse survit à un aller-retour JSON', () => {
    const result = checkConnection(
      XLR_CATALOG,
      xlrInstallation(),
      cableBetween('c1', 'xlr-mm', 'mic-1.out', 'desk-1.in-1'),
    );
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });
});
