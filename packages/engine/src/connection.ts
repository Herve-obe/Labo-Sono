// Règle de branchement (PRD, section 4 ; contrat du lot L1, partie 2.7).
//
// Le moteur refuse ce qui est mécaniquement impossible et accepte tout le reste, quel que soit le
// sens des ports et la nature des signaux : les défauts électriques sont l'affaire du calcul.
import type {
  CableDef,
  CableEnd,
  CableInstance,
  Catalog,
  ConnectionCheck,
  ConnectionRefusal,
  Connector,
  ConnectorGender,
  Installation,
  PortDef,
} from './domain';

// Nom français des connecteurs, pour les messages. « speakON » et « etherCON » sont les noms
// employés par le PRD (D-018).
const CONNECTOR_LABELS: Record<Connector, string> = {
  xlr3: 'XLR 3 points',
  'jack635-trs': 'jack 6,35 mm TRS',
  'jack635-ts': 'jack 6,35 mm TS',
  minijack35: 'mini-jack 3,5 mm',
  rca: 'RCA',
  'speakon-nl2': 'speakON NL2',
  'speakon-nl4': 'speakON NL4',
  rj45: 'RJ45',
  ethercon: 'etherCON',
  bnc: 'BNC',
  multipin: 'multipaire',
  'usb-a': 'USB A',
  'usb-b': 'USB B',
  'usb-c': 'USB C',
};

const GENDER_LABELS: Record<ConnectorGender, string> = { male: 'mâle', female: 'femelle' };

// Couples (fiche du câble, embase du port) admis alors que les connecteurs diffèrent.
// Matrice du contrat (partie 2.7), présentée à Hervé le 10/12/2026.
const COMPATIBLE_PAIRS: readonly (readonly [plug: Connector, socket: Connector])[] = [
  // Même diamètre ; la liaison devient asymétrique.
  ['jack635-ts', 'jack635-trs'],
  ['jack635-trs', 'jack635-ts'],
  // La fiche 2 points entre dans l'embase 4 points (l'inverse est impossible).
  ['speakon-nl2', 'speakon-nl4'],
  // La fiche nue entre dans l'embase renforcée (l'inverse est impossible).
  ['rj45', 'ethercon'],
];

function plugFits(plug: Connector, socket: Connector): boolean {
  return (
    plug === socket ||
    COMPATIBLE_PAIRS.some(
      ([allowedPlug, allowedSocket]) => allowedPlug === plug && allowedSocket === socket,
    )
  );
}

function refuse(reason: ConnectionRefusal, message: string): ConnectionCheck {
  return { ok: false, reason, message };
}

interface ResolvedEnd {
  device: string;
  port: PortDef;
  plug: CableEnd;
}

function isPortRef(value: unknown): value is { device: string; port: string } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { device?: unknown; port?: unknown };
  return typeof candidate.device === 'string' && typeof candidate.port === 'string';
}

// Dit si un câble peut être branché là où il est décrit, sans le poser : l'installation n'est pas
// modifiée. Les contrôles suivent l'ordre de CONNECTION_REFUSALS : références, port libre,
// connecteurs, genres.
export function checkConnection(
  catalog: Catalog,
  installation: Installation,
  cable: CableInstance,
): ConnectionCheck {
  const cableDef: CableDef | undefined = catalog.cables.find(
    (candidate) => candidate.id === cable.def,
  );
  if (cableDef === undefined) {
    return refuse(
      'unknown-reference',
      `Le câble « ${String(cable.id)} » cite un modèle absent du catalogue : « ${String(cable.def)} ».`,
    );
  }
  const refs: readonly unknown[] = Array.isArray(cable.ends) ? cable.ends : [];
  const first = refs[0];
  const second = refs[1];
  if (refs.length !== 2 || !isPortRef(first) || !isPortRef(second)) {
    return refuse(
      'unknown-reference',
      `Le câble « ${String(cable.id)} » n'a pas ses deux extrémités, chacune sur un port.`,
    );
  }

  // 1. Références : appareil, modèle, port.
  const ends: ResolvedEnd[] = [];
  for (const [index, ref] of [first, second].entries()) {
    const instance = installation.devices.find((candidate) => candidate.id === ref.device);
    if (instance === undefined) {
      return refuse(
        'unknown-reference',
        `Le câble « ${cable.id} » vise un appareil absent de l'installation : « ${ref.device} ».`,
      );
    }
    const def = catalog.equipment.find((candidate) => candidate.id === instance.def);
    if (def === undefined) {
      return refuse(
        'unknown-reference',
        `L'appareil « ${instance.id} » cite un modèle absent du catalogue : « ${instance.def} ».`,
      );
    }
    const port = def.ports.find((candidate) => candidate.id === ref.port);
    if (port === undefined) {
      return refuse(
        'unknown-reference',
        `L'appareil « ${instance.id} » n'a pas de port « ${ref.port} ».`,
      );
    }
    const plug = cableDef.ends[index];
    if (plug === undefined) {
      return refuse(
        'unknown-reference',
        `Le modèle de câble « ${cableDef.id} » ne décrit pas ses deux extrémités.`,
      );
    }
    ends.push({ device: instance.id, port, plug });
  }

  // 2. Port libre.
  // HYPOTHÈSE DU SIMULATEUR (D-033) : un câble de même identifiant qu'un câble déjà posé est ce
  // câble lui-même, que l'on déplace. Il ne se prend pas la place à lui-même (l'unicité des
  // identifiants est garantie par l'interface).
  if (first.device === second.device && first.port === second.port) {
    return refuse(
      'port-occupied',
      `Les deux extrémités du câble visent le même port « ${ends[0]?.port.label ?? first.port} » de l'appareil « ${first.device} ».`,
    );
  }
  for (const end of ends) {
    const taken = installation.cables.some(
      (other) =>
        other.id !== cable.id &&
        other.ends.some((ref) => ref.device === end.device && ref.port === end.port.id),
    );
    if (taken) {
      return refuse(
        'port-occupied',
        `Le port « ${end.port.label} » de l'appareil « ${end.device} » reçoit déjà un câble.`,
      );
    }
  }

  // 3. Connecteurs : identiques, ou couple admis par la matrice.
  for (const end of ends) {
    if (!plugFits(end.plug.connector, end.port.connector)) {
      return refuse(
        'connector-mismatch',
        `Une fiche ${CONNECTOR_LABELS[end.plug.connector]} n'entre pas dans une embase ${CONNECTOR_LABELS[end.port.connector]} (port « ${end.port.label} » de l'appareil « ${end.device} »).`,
      );
    }
  }

  // 4. Genres : opposés. Un genre absent d'un côté ne contraint rien.
  for (const end of ends) {
    if (
      end.plug.gender !== undefined &&
      end.port.gender !== undefined &&
      end.plug.gender === end.port.gender
    ) {
      const gender = GENDER_LABELS[end.plug.gender];
      return refuse(
        'gender-mismatch',
        `Une fiche ${gender} n'entre pas dans une embase ${gender} (port « ${end.port.label} » de l'appareil « ${end.device} »).`,
      );
    }
  }

  return { ok: true };
}
