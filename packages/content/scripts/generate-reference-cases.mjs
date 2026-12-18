// Écrit packages/content/data/reference-cases.json : les 50 cas de référence du lot L1 sous forme
// calculable (contrat du lot L1, partie 3).
//
// Usage, à la racine du dépôt :
//   node packages/content/scripts/generate-reference-cases.mjs           écrit le fichier
//   node packages/content/scripts/generate-reference-cases.mjs --check   contrôle qu'il est à jour
//
// Le cahier validé par Hervé (docs/lots/L1-cas-de-reference.json, D-028) fait foi : l'intitulé et
// les résultats attendus de chaque cas en sont recopiés tels quels. Ce script n'utilise pas le
// moteur et ne calcule aucun résultat : il décrit seulement, cas par cas, l'installation ou la
// suite de conversions qui permet au moteur de retrouver le résultat du cahier.
//
// Les appareils décrits ici portent les valeurs du cahier (« Données » de chaque cas). Ce sont des
// DONNÉES DE TEST : elles ne décrivent pas le catalogue et sont dispensées de la règle D-012.
// Quand le cahier ne donne pas une valeur dont le résultat ne dépend pas (impédance d'un micro
// qui n'est branché à rien, par exemple), le champ reste absent : rien n'est inventé.
//
// Deux valeurs n'ont pas de sens physique dans le cahier et sont fixées ici :
//   - la longueur des câbles, 1 m : les câbles sont sans perte (PRD, section 4). Depuis le lot L2,
//     un modèle de câble déclare les longueurs qu'il propose (« lengthsM ») : un câble de test ne
//     propose que cette longueur. Le moteur de signal ne lit pas cette liste ;
//   - la distance du micro, 1 m, quand le cahier donne le niveau « à la capsule » : à 1 m, le
//     niveau à la capsule est celui de la source.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const repoDir = fileURLToPath(new URL('../../..', import.meta.url));
const notebookFile = `${repoDir}docs/lots/L1-cas-de-reference.json`;
const settingsFile = `${repoDir}packages/content/data/engine-settings.json`;
const outputFile = `${repoDir}packages/content/data/reference-cases.json`;

const notebook = JSON.parse(readFileSync(notebookFile, 'utf8'));
const settings = JSON.parse(readFileSync(settingsFile, 'utf8'));

// Alignement : niveau analogique, en dBu, qui correspond à 0 dBFS (EBU R 68).
const ALIGNMENT = settings.alignmentDbuAt0Dbfs.value;

const CABLE_LENGTH_M = 1;
const CAPSULE_DISTANCE_M = 1;

// Nombre écrit à la française, pour les libellés.
function fr(value) {
  return String(value).replace('.', ',');
}

// Impédance lisible : 200 Ω, 1,5 kΩ, 1 MΩ.
function ohms(value) {
  if (value >= 1e6) {
    return `${fr(value / 1e6)} MΩ`;
  }
  if (value >= 1000) {
    return `${fr(value / 1000)} kΩ`;
  }
  return `${fr(value)} Ω`;
}

// ---------------------------------------------------------------------------------------------
// Câbles de test
// ---------------------------------------------------------------------------------------------

const XLR = {
  id: 'xlr',
  label: 'Câble XLR de test',
  // Extrémité 0 : femelle, pour une sortie (embase mâle). Extrémité 1 : mâle, pour une entrée.
  ends: [
    { connector: 'xlr3', gender: 'female' },
    { connector: 'xlr3', gender: 'male' },
  ],
  balanced: true,
  lengthsM: [CABLE_LENGTH_M],
};
const JACK = {
  id: 'jack',
  label: 'Câble jack asymétrique de test',
  ends: [{ connector: 'jack635-ts' }, { connector: 'jack635-ts' }],
  balanced: false,
  lengthsM: [CABLE_LENGTH_M],
};
const COAX = {
  id: 'coax',
  label: 'Câble coaxial numérique de test',
  ends: [{ connector: 'bnc' }, { connector: 'bnc' }],
  balanced: false,
  lengthsM: [CABLE_LENGTH_M],
};

// ---------------------------------------------------------------------------------------------
// Profils de test
// ---------------------------------------------------------------------------------------------

// Le cahier donne un seul niveau par source : les trois niveaux de jeu portent la même valeur.
function sameAtEveryEffort(level) {
  return { low: level, medium: level, high: level };
}

// Source acoustique : niveau moyen en dB SPL à 1 m, facteur de crête nul si le cahier n'en donne
// pas (crête et niveau moyen sont alors égaux).
function acousticProfile(splDb, crestDb = 0) {
  return {
    id: 'acoustic',
    label: `Source acoustique de test : ${fr(splDb)} dB SPL à 1 m`,
    kind: 'acoustic',
    unit: 'dB SPL',
    mean: sameAtEveryEffort(splDb),
    crestDb,
    assumptions: [],
  };
}

// Source électrique : niveau à vide, sans facteur de crête.
function electricProfile(level, unit = 'dBu') {
  return {
    id: 'electric',
    label: `Source électrique de test : ${fr(level)} ${unit} à vide`,
    kind: 'electric',
    unit,
    mean: sameAtEveryEffort(level),
    crestDb: 0,
    assumptions: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Équipements de test
// ---------------------------------------------------------------------------------------------

function xlrPort(id, label, direction, signal, extra = {}) {
  return {
    id,
    label,
    connector: 'xlr3',
    gender: direction === 'in' ? 'female' : 'male',
    direction,
    signal,
    balanced: true,
    ...extra,
  };
}

// Ajoute l'impédance à un port quand le cahier la donne.
function withImpedance(impedanceOhm) {
  return impedanceOhm === undefined ? {} : { impedanceOhm };
}

// Micro : une capsule sur la sortie « out ».
function microphone({ sensitivityMvPa, impedanceOhm }) {
  return {
    id: 'test-mic',
    family: 'microphone',
    label: `Micro de test : ${fr(sensitivityMvPa)} mV/Pa`,
    ports: [
      xlrPort('out', 'Sortie micro', 'out', 'mic', {
        ...withImpedance(impedanceOhm),
        sensitivity: { value: sensitivityMvPa, unit: 'mV/Pa' },
      }),
    ],
    params: [],
    behavior: 'test-microphone',
    paths: [],
    generators: [{ kind: 'capsule', port: 'out' }],
    phantomSupplies: [],
    assumptions: [],
  };
}

const EFFORT_PARAM = {
  id: 'effort',
  label: 'Niveau de jeu',
  kind: 'enum',
  default: 'medium',
  options: [
    { value: 'low', label: 'Faible' },
    { value: 'medium', label: 'Moyen' },
    { value: 'high', label: 'Fort' },
  ],
};

// Source électrique : un générateur sur la sortie « out », qui lit le profil « electric » du cas.
// « jack » : sortie asymétrique sur jack (instrument, lecteur) ; sinon sortie symétrique sur XLR.
function electricSource({ id = 'test-source', signal, impedanceOhm, jack = false }) {
  const out = jack
    ? {
        id: 'out',
        label: 'Sortie',
        connector: 'jack635-ts',
        direction: 'out',
        signal,
        balanced: false,
        ...withImpedance(impedanceOhm),
      }
    : xlrPort('out', 'Sortie', 'out', signal, withImpedance(impedanceOhm));
  return {
    id,
    family: 'source',
    label:
      impedanceOhm === undefined
        ? 'Source électrique de test'
        : `Source électrique de test : ${ohms(impedanceOhm)}`,
    ports: [out],
    params: [EFFORT_PARAM],
    behavior: 'test-source',
    paths: [],
    generators: [{ kind: 'electric', port: 'out', profile: 'electric', effortParam: 'effort' }],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Charge seule : une entrée « in » sans chemin interne (contrat, partie 7, point 2).
function load({ signal, impedanceOhm }) {
  return {
    id: 'test-load',
    family: 'console',
    label: `Entrée de test : ${ohms(impedanceOhm)}`,
    ports: [xlrPort('in', 'Entrée', 'in', signal, { impedanceOhm })],
    params: [],
    behavior: 'test-load',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Entrée à gain réglable : entrée « in », chemin actif, sortie « out ».
//   pad     : atténuateur de 20 dB commandé par le paramètre « pad » (cas 30) ;
//   digital : le chemin finit par un convertisseur, la sortie est numérique.
// La sortie analogique n'a pas d'impédance : le cahier n'en donne pas, et elle n'est pas chargée.
function preamp({ signal = 'mic', impedanceOhm, pad = false, digital = false }) {
  const stages = [];
  const params = [{ id: 'gain', label: 'Gain', kind: 'number', default: 0, unit: 'dB' }];
  if (pad) {
    stages.push({ kind: 'pad', db: 20, when: { param: 'pad' } });
    params.push({ id: 'pad', label: 'Atténuateur', kind: 'boolean', default: false });
  }
  stages.push({ kind: 'gain', db: { param: 'gain' } });
  if (digital) {
    stages.push({ kind: 'adc' });
  }
  return {
    id: 'test-preamp',
    family: 'console',
    label: `Entrée à gain réglable de test : ${ohms(impedanceOhm)}`,
    ports: [
      xlrPort('in', 'Entrée', 'in', signal, { impedanceOhm }),
      digital
        ? {
            id: 'out',
            label: 'Sortie numérique',
            connector: 'bnc',
            direction: 'out',
            signal: 'digital',
          }
        : xlrPort('out', 'Sortie ligne', 'out', 'line'),
    ],
    params,
    behavior: 'test-preamp',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

const INSTRUMENT_INPUT = {
  id: 'in',
  label: 'Entrée instrument',
  connector: 'jack635-ts',
  direction: 'in',
  signal: 'instrument',
  balanced: false,
};

// Boîte de direct passive : transformateur idéal de rapport n:1.
function passiveDi(ratio) {
  return {
    id: 'test-di-passive',
    family: 'source',
    label: `Boîte de direct passive de test : rapport ${fr(ratio)}:1`,
    ports: [INSTRUMENT_INPUT, xlrPort('out', 'Sortie micro', 'out', 'mic')],
    params: [],
    behavior: 'test-di-passive',
    paths: [
      { from: 'in', to: 'out', coupling: 'passive', stages: [{ kind: 'transformer', ratio }] },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Boîte de direct active des cas 39 et 40 : entrée de 1 MΩ, gain de 0 dB, sortie de 150 Ω ;
// atténuateur de 20 dB commandé par le paramètre « pad ». Le cahier ne parle pas d'alimentation :
// la sortie ne demande pas le 48 V.
function activeDi() {
  return {
    id: 'test-di-active',
    family: 'source',
    label: 'Boîte de direct active de test',
    ports: [
      { ...INSTRUMENT_INPUT, impedanceOhm: 1000000 },
      xlrPort('out', 'Sortie micro', 'out', 'mic', { impedanceOhm: 150 }),
    ],
    params: [{ id: 'pad', label: 'Atténuateur', kind: 'boolean', default: false }],
    behavior: 'test-di-active',
    paths: [
      {
        from: 'in',
        to: 'out',
        coupling: 'active',
        stages: [
          { kind: 'pad', db: 20, when: { param: 'pad' } },
          { kind: 'gain', db: 0 },
        ],
      },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Câble en Y : une entrée « in » reliée par un fil à chacune de ses sorties « out-1 », « out-2 »...
function ySplit(outputs, signal) {
  const ids = Array.from({ length: outputs }, (_unused, index) => `out-${index + 1}`);
  return {
    id: 'test-y-split',
    family: 'transport',
    label: `Câble en Y de test : ${outputs} sorties`,
    ports: [
      xlrPort('in', 'Entrée', 'in', signal),
      ...ids.map((id, index) => xlrPort(id, `Sortie ${index + 1}`, 'out', signal)),
    ],
    params: [],
    behavior: 'test-y-split',
    paths: ids.map((to) => ({
      from: 'in',
      to,
      coupling: 'passive',
      transparent: true,
      stages: [],
    })),
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Câble en Y monté à l'envers : deux entrées « in-1 » et « in-2 » reliées par un fil à la sortie.
function yJoin() {
  return {
    id: 'test-y-join',
    family: 'transport',
    label: 'Câble en Y de test : deux entrées réunies',
    ports: [
      xlrPort('in-1', 'Entrée 1', 'in', 'line'),
      xlrPort('in-2', 'Entrée 2', 'in', 'line'),
      xlrPort('out', 'Sortie', 'out', 'line'),
    ],
    params: [],
    behavior: 'test-y-join',
    paths: ['in-1', 'in-2'].map((from) => ({
      from,
      to: 'out',
      coupling: 'passive',
      transparent: true,
      stages: [],
    })),
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Splitter passif : une sortie directe et une sortie isolée par un transformateur idéal 1:1.
function splitter() {
  return {
    id: 'test-splitter',
    family: 'transport',
    label: 'Splitter passif de test',
    ports: [
      xlrPort('in', 'Entrée', 'in', 'mic'),
      xlrPort('direct', 'Sortie directe', 'out', 'mic'),
      xlrPort('iso', 'Sortie isolée', 'out', 'mic'),
    ],
    params: [],
    behavior: 'test-splitter',
    paths: [
      { from: 'in', to: 'direct', coupling: 'passive', transparent: true, stages: [] },
      {
        from: 'in',
        to: 'iso',
        coupling: 'passive',
        transparent: true,
        stages: [{ kind: 'transformer', ratio: 1 }],
      },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Multipaire : une paire, sans perte (PRD, section 4).
function multicore() {
  return {
    id: 'test-multicore',
    family: 'transport',
    label: 'Multipaire de test : une paire',
    ports: [xlrPort('in', 'Entrée 1', 'in', 'mic'), xlrPort('out', 'Sortie 1', 'out', 'mic')],
    params: [],
    behavior: 'test-multicore',
    paths: [{ from: 'in', to: 'out', coupling: 'passive', transparent: true, stages: [] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Convertisseur analogique vers numérique : entrée ligne « in », sortie numérique « out ».
function adConverter(impedanceOhm) {
  return {
    id: 'test-adc',
    family: 'transport',
    label: 'Convertisseur analogique vers numérique de test',
    ports: [
      xlrPort('in', 'Entrée ligne', 'in', 'line', { impedanceOhm }),
      {
        id: 'out',
        label: 'Sortie numérique',
        connector: 'bnc',
        direction: 'out',
        signal: 'digital',
      },
    ],
    params: [],
    behavior: 'test-adc',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'adc' }] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Convertisseur numérique vers analogique : entrée numérique « in », sortie ligne « out ».
function daConverter(outputOhm) {
  return {
    id: 'test-dac',
    family: 'transport',
    label: 'Convertisseur numérique vers analogique de test',
    ports: [
      { id: 'in', label: 'Entrée numérique', connector: 'bnc', direction: 'in', signal: 'digital' },
      xlrPort('out', 'Sortie ligne', 'out', 'line', { impedanceOhm: outputOhm }),
    ],
    params: [],
    behavior: 'test-dac',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'dac' }] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Installation
// ---------------------------------------------------------------------------------------------

function device(id, def, params = {}) {
  return { id, def: def.id, params };
}

// Référence de port écrite « appareil.port ».
function ref(text) {
  const [deviceId, portId] = text.split('.');
  return { device: deviceId, port: portId };
}

// Câble posé : l'extrémité 0 de sa description va dans « first », l'extrémité 1 dans « second ».
function link(id, cable, first, second) {
  return { id, def: cable.id, lengthM: CABLE_LENGTH_M, ends: [ref(first), ref(second)] };
}

// Sondes.
function level(port, value = 'peak', origin = undefined) {
  return origin === undefined
    ? { kind: 'level', port: ref(port), value }
    : { kind: 'level', port: ref(port), value, origin };
}
function difference(port, minus) {
  return { kind: 'difference', port: ref(port), minus: ref(minus), value: 'peak' };
}
function gainToTarget(port, target) {
  return { kind: 'gain-to-target', port: ref(port), value: 'peak', target };
}

// Liste sans doublon des câbles utilisés par une installation.
function cablesUsed(cableInstances) {
  return [XLR, JACK, COAX].filter((cable) =>
    cableInstances.some((instance) => instance.def === cable.id),
  );
}

function installationCase({ equipment, sourceProfiles, devices, cables = [], acoustic, probes }) {
  return {
    kind: 'installation',
    equipment,
    cables: cablesUsed(cables),
    sourceProfiles,
    installation: {
      devices,
      cables,
      acousticSources:
        acoustic === undefined ? [] : [{ id: 'source', profile: 'acoustic', effort: 'medium' }],
      placements:
        acoustic === undefined
          ? []
          : [{ source: 'source', microphone: 'mic', distanceM: acoustic.distanceM }],
    },
    probes,
  };
}

// ---------------------------------------------------------------------------------------------
// Formes de cas
// ---------------------------------------------------------------------------------------------

function conversion(...steps) {
  return { kind: 'conversion', steps: steps.map(([fn, ...args]) => ({ fn, args })) };
}

// Groupe B : un micro seul devant une source ; on lit le niveau à vide de sa sortie.
function microphoneAlone({ sensitivityMvPa, splDb, crestDb = 0, distanceM = CAPSULE_DISTANCE_M }) {
  const mic = microphone({ sensitivityMvPa });
  return installationCase({
    equipment: [mic],
    sourceProfiles: [acousticProfile(splDb, crestDb)],
    devices: [device('mic', mic)],
    acoustic: { distanceM },
    probes: [level('mic.out')],
  });
}

// Groupe C, cas 24 et 25 : une source de 0 dBu à vide, qui tient lieu de micro, sur plusieurs
// entrées en parallèle. La perte se lit comme le niveau d'une entrée (contrat, partie 3).
function sourceOnParallelInputs({ sourceOhm, inputOhm, inputs }) {
  const source = electricSource({ signal: 'mic', impedanceOhm: sourceOhm });
  const y = ySplit(inputs, 'mic');
  const input = load({ signal: 'mic', impedanceOhm: inputOhm });
  const numbers = Array.from({ length: inputs }, (_unused, index) => index + 1);
  return installationCase({
    equipment: [source, y, input],
    sourceProfiles: [electricProfile(0)],
    devices: [
      device('src', source),
      device('y', y),
      ...numbers.map((n) => device(`in-${n}`, input)),
    ],
    cables: [
      link('c-src', XLR, 'src.out', 'y.in'),
      ...numbers.map((n) => link(`c-${n}`, XLR, `y.out-${n}`, `in-${n}.in`)),
    ],
    probes: [level('in-1.in')],
  });
}

// Groupes D et G : source acoustique, micro, entrée à gain réglable. « probe » choisit la
// grandeur lue.
function microphoneChain({
  sensitivityMvPa,
  micOhm,
  splDb,
  crestDb = 0,
  inputOhm,
  gainDb,
  pad = false,
  digital = false,
  probe,
}) {
  const mic = microphone({ sensitivityMvPa, impedanceOhm: micOhm });
  const pre = preamp({ impedanceOhm: inputOhm, pad, digital });
  const params = {};
  if (gainDb !== undefined) {
    params.gain = gainDb;
  }
  if (pad) {
    params.pad = true;
  }
  return installationCase({
    equipment: [mic, pre],
    sourceProfiles: [acousticProfile(splDb, crestDb)],
    devices: [device('mic', mic), device('pre', pre, params)],
    cables: [link('c-mic', XLR, 'mic.out', 'pre.in')],
    acoustic: { distanceM: CAPSULE_DISTANCE_M },
    probes: [probe],
  });
}

// Groupe E, cas 35 et 36 : le gain en tension d'une boîte de direct passive se lit comme l'écart
// entre sa sortie et son entrée, rien n'étant branché au secondaire.
function transformerGain(ratio) {
  const source = electricSource({ signal: 'instrument', jack: true });
  const di = passiveDi(ratio);
  return installationCase({
    equipment: [source, di],
    sourceProfiles: [electricProfile(0)],
    devices: [device('src', source), device('di', di)],
    cables: [link('c-src', JACK, 'src.out', 'di.in')],
    probes: [difference('di.out', 'di.in')],
  });
}

// Source électrique sur jack, boîte de direct, puis entrée micro. « input » est l'équipement
// d'arrivée (charge seule ou entrée à gain réglable) ; « between » un appareil passif placé entre
// la boîte de direct et l'entrée (multipaire).
function directBoxChain({
  level: sourceLevel,
  unit = 'dBu',
  signal = 'instrument',
  sourceOhm,
  di,
  diParams = {},
  input,
  inputParams = {},
  between,
  probe,
}) {
  const source = electricSource({ signal, impedanceOhm: sourceOhm, jack: true });
  const equipment = [source, di];
  const devices = [device('src', source), device('di', di, diParams)];
  const cables = [link('c-src', JACK, 'src.out', 'di.in')];
  if (between === undefined) {
    cables.push(link('c-di', XLR, 'di.out', 'input.in'));
  } else {
    equipment.push(between);
    devices.push(device('multi', between));
    cables.push(link('c-di', XLR, 'di.out', 'multi.in'));
    cables.push(link('c-multi', XLR, 'multi.out', 'input.in'));
  }
  equipment.push(input);
  devices.push(device('input', input, inputParams));
  return installationCase({
    equipment,
    sourceProfiles: [electricProfile(sourceLevel, unit)],
    devices,
    cables,
    probes: [probe],
  });
}

// Groupe F, cas 41 et 42 : deux sorties ligne de 0 dBu à vide réunies par un câble en Y sur une
// entrée ligne. La perte de chaque signal se lit comme son niveau sur l'entrée.
// « read » : origines des signaux lus, dans l'ordre des résultats du cahier.
function outputsInParallel({ firstOhm, secondOhm, inputOhm, read }) {
  const first = electricSource({ id: 'test-source-1', signal: 'line', impedanceOhm: firstOhm });
  const second = electricSource({ id: 'test-source-2', signal: 'line', impedanceOhm: secondOhm });
  const y = yJoin();
  const input = load({ signal: 'line', impedanceOhm: inputOhm });
  return installationCase({
    equipment: [first, second, y, input],
    sourceProfiles: [electricProfile(0)],
    devices: [device('src-1', first), device('src-2', second), device('y', y), device('in', input)],
    cables: [
      link('c-1', XLR, 'src-1.out', 'y.in-1'),
      link('c-2', XLR, 'src-2.out', 'y.in-2'),
      link('c-in', XLR, 'y.out', 'in.in'),
    ],
    probes: read.map((origin) => level('in.in', 'peak', origin)),
  });
}

// ---------------------------------------------------------------------------------------------
// Les 50 cas, dans l'ordre du cahier
// ---------------------------------------------------------------------------------------------

// Chaîne des cas 27 et 28 : micro de 2 mV/Pa et 200 Ω, 94 dB SPL, entrée de 2 kΩ, gain de 40 dB.
const CASE_27 = { sensitivityMvPa: 2, micOhm: 200, splDb: 94, inputOhm: 2000, gainDb: 40 };
// Chaîne des cas 46 et 47 : même micro, niveau moyen de 94 dB SPL et crête de 108 dB SPL (facteur
// de crête de 14 dB, cas 33), gain de 50 dB, convertisseur.
const CASE_46 = {
  sensitivityMvPa: 2,
  micOhm: 200,
  splDb: 94,
  crestDb: 14,
  inputOhm: 2000,
  gainDb: 50,
  digital: true,
};

// Cas 45 et 48 : la source et l'entrée du convertisseur sont choisies pour que la perte du pont
// diviseur soit négligeable (contrat, partie 7, point 19) : 1 Ω sur 10 kΩ, soit 0,0009 dB.
const NEGLIGIBLE_SOURCE_OHM = 1;
const CONVERTER_INPUT_OHM = 10000;

const CASES = {
  // A. Conversions de niveaux
  1: conversion(['voltsToDbu', 1.23]),
  2: conversion(['dbvToDbu', -10]),
  3: conversion(['voltsToDbu', 2]),
  4: conversion(['dbuToDbv', 4]),
  5: conversion(['dbuToDbfs', 0, ALIGNMENT]),
  6: conversion(['dbuToDbfs', 4, ALIGNMENT]),
  7: conversion(['dbvToDbu', -10], ['dbuToDbfs', ALIGNMENT]),
  8: conversion(['dbfsToDbu', -6, ALIGNMENT]),

  // B. Niveau de sortie à vide d'un microphone
  9: microphoneAlone({ sensitivityMvPa: 2, splDb: 94 }),
  10: microphoneAlone({ sensitivityMvPa: 2, splDb: 114 }),
  11: microphoneAlone({ sensitivityMvPa: 1.5, splDb: 74 }),
  12: microphoneAlone({ sensitivityMvPa: 25, splDb: 94 }),
  13: microphoneAlone({ sensitivityMvPa: 0.5, splDb: 94 }),
  14: microphoneAlone({ sensitivityMvPa: 4, splDb: 130 }),
  15: microphoneAlone({ sensitivityMvPa: 2, splDb: 86, crestDb: 14 }),
  16: microphoneAlone({ sensitivityMvPa: 2, splDb: 60, distanceM: 0.1 }),

  // C. Pont diviseur entre impédance de source et impédance de charge
  17: conversion(['dividerLossDb', 200, 1000]),
  18: conversion(['dividerLossDb', 150, 2000]),
  19: conversion(['dividerLossDb', 200, 3000]),
  20: conversion(['dividerLossDb', 100, 10000]),
  21: conversion(['dividerLossDb', 10000, 10000]),
  22: conversion(['dividerLossDb', 10000, 1000000]),
  23: conversion(['dividerLossDb', 10000, 2000]),
  24: sourceOnParallelInputs({ sourceOhm: 200, inputOhm: 2000, inputs: 2 }),
  25: sourceOnParallelInputs({ sourceOhm: 150, inputOhm: 1500, inputs: 3 }),
  26: conversion(['dividerLossDb', 600, 600]),

  // D. Chaînes micro, entrée et gain
  27: microphoneChain({ ...CASE_27, probe: level('pre.out') }),
  // Cible : 0 dBu après le gain. La sonde est placée avant l'étage de gain.
  28: microphoneChain({ ...CASE_27, probe: gainToTarget('pre.in', 0) }),
  29: microphoneChain({
    sensitivityMvPa: 2,
    micOhm: 150,
    splDb: 104,
    inputOhm: 3000,
    gainDb: 30,
    probe: level('pre.out'),
  }),
  30: microphoneChain({
    sensitivityMvPa: 25,
    micOhm: 50,
    splDb: 120,
    inputOhm: 2000,
    pad: true,
    gainDb: 20,
    probe: level('pre.out'),
  }),
  31: microphoneChain({
    sensitivityMvPa: 0.5,
    micOhm: 300,
    splDb: 94,
    inputOhm: 1500,
    gainDb: 60,
    probe: level('pre.out'),
  }),
  32: microphoneChain({
    sensitivityMvPa: 2,
    micOhm: 200,
    splDb: 94,
    inputOhm: 2000,
    gainDb: 45,
    digital: true,
    probe: level('pre.out'),
  }),
  // Cible : crête à -12 dBFS, ce qui correspond à -12 + 18 dBu avant la conversion. Le cahier ne
  // donne pas de gain : le paramètre garde sa valeur par défaut.
  33: microphoneChain({
    sensitivityMvPa: 2,
    micOhm: 200,
    splDb: 94,
    crestDb: 14,
    inputOhm: 2000,
    digital: true,
    probe: gainToTarget('pre.in', -12 + ALIGNMENT),
  }),
  34: (() => {
    const source = electricSource({ signal: 'line', impedanceOhm: 1000 });
    const pre = preamp({ signal: 'line', impedanceOhm: 10000 });
    return installationCase({
      equipment: [source, pre],
      sourceProfiles: [electricProfile(-10, 'dBV')],
      devices: [device('src', source), device('pre', pre, { gain: 12 })],
      cables: [link('c-src', XLR, 'src.out', 'pre.in')],
      probes: [level('pre.out')],
    });
  })(),

  // E. Boîte de direct
  35: transformerGain(12),
  36: transformerGain(10),
  37: directBoxChain({
    level: -20,
    sourceOhm: 10000,
    di: passiveDi(12),
    input: preamp({ impedanceOhm: 1500 }),
    inputParams: { gain: 40 },
    probe: level('input.out'),
  }),
  38: directBoxChain({
    level: -20,
    sourceOhm: 10000,
    di: passiveDi(12),
    input: load({ signal: 'mic', impedanceOhm: 1000 }),
    probe: level('input.in'),
  }),
  39: directBoxChain({
    level: -20,
    sourceOhm: 10000,
    di: activeDi(),
    input: load({ signal: 'mic', impedanceOhm: 2000 }),
    probe: level('input.in'),
  }),
  40: directBoxChain({
    level: 4,
    sourceOhm: 100,
    di: activeDi(),
    diParams: { pad: true },
    input: load({ signal: 'mic', impedanceOhm: 1500 }),
    probe: level('input.in'),
  }),

  // F. Sorties en parallèle et répartition
  41: outputsInParallel({ firstOhm: 100, secondOhm: 100, inputOhm: 10000, read: ['src-1'] }),
  // Résultats du cahier : d'abord le signal de la sortie de 1 kΩ, puis celui de la sortie de 100 Ω.
  42: outputsInParallel({
    firstOhm: 100,
    secondOhm: 1000,
    inputOhm: 10000,
    read: ['src-2', 'src-1'],
  }),
  // Une source de 0 dBu à vide et de 200 Ω tient lieu de micro. On lit l'entrée servie par la
  // sortie isolée : les deux entrées reçoivent le même niveau.
  43: (() => {
    const source = electricSource({ signal: 'mic', impedanceOhm: 200 });
    const split = splitter();
    const input = load({ signal: 'mic', impedanceOhm: 2000 });
    return installationCase({
      equipment: [source, split, input],
      sourceProfiles: [electricProfile(0)],
      devices: [
        device('src', source),
        device('split', split),
        device('in-direct', input),
        device('in-iso', input),
      ],
      cables: [
        link('c-src', XLR, 'src.out', 'split.in'),
        link('c-direct', XLR, 'split.direct', 'in-direct.in'),
        link('c-iso', XLR, 'split.iso', 'in-iso.in'),
      ],
      probes: [level('in-iso.in')],
    });
  })(),
  44: directBoxChain({
    level: -10,
    unit: 'dBV',
    signal: 'line',
    sourceOhm: 1000,
    di: passiveDi(12),
    input: load({ signal: 'mic', impedanceOhm: 1500 }),
    probe: level('input.in'),
  }),

  // G. Numérique, crêtes et chaînes complètes
  45: (() => {
    const source = electricSource({ signal: 'line', impedanceOhm: NEGLIGIBLE_SOURCE_OHM });
    const adc = adConverter(CONVERTER_INPUT_OHM);
    return installationCase({
      equipment: [source, adc],
      sourceProfiles: [electricProfile(20)],
      devices: [device('src', source), device('adc', adc)],
      cables: [link('c-src', XLR, 'src.out', 'adc.in')],
      probes: [level('adc.out')],
    });
  })(),
  46: microphoneChain({ ...CASE_46, probe: level('pre.out', 'peak') }),
  47: microphoneChain({ ...CASE_46, probe: level('pre.out', 'mean') }),
  // Le niveau numérique de -20 dBFS s'obtient en convertissant un niveau analogique de
  // -20 + 18 dBu, pris sur une source de 1 Ω.
  48: (() => {
    const source = electricSource({ signal: 'line', impedanceOhm: NEGLIGIBLE_SOURCE_OHM });
    const adc = adConverter(CONVERTER_INPUT_OHM);
    const dac = daConverter(100);
    const input = load({ signal: 'line', impedanceOhm: 10000 });
    return installationCase({
      equipment: [source, adc, dac, input],
      sourceProfiles: [electricProfile(-20 + ALIGNMENT)],
      devices: [device('src', source), device('adc', adc), device('dac', dac), device('in', input)],
      cables: [
        link('c-src', XLR, 'src.out', 'adc.in'),
        link('c-digital', COAX, 'adc.out', 'dac.in'),
        link('c-in', XLR, 'dac.out', 'in.in'),
      ],
      probes: [level('in.in')],
    });
  })(),
  // Le cahier donne la crête de la source, 120 dB SPL à 1 m, sans facteur de crête.
  49: microphoneAlone({ sensitivityMvPa: 1.5, splDb: 120, distanceM: 0.05 }),
  50: directBoxChain({
    level: -20,
    sourceOhm: 10000,
    di: passiveDi(12),
    between: multicore(),
    input: preamp({ impedanceOhm: 2000, digital: true }),
    inputParams: { gain: 35 },
    probe: level('input.out'),
  }),
};

// ---------------------------------------------------------------------------------------------
// Assemblage et écriture
// ---------------------------------------------------------------------------------------------

function build() {
  const cases = notebook.cases.map((entry) => {
    const shape = CASES[entry.id];
    if (shape === undefined) {
      throw new Error(`cas ${entry.id} du cahier sans forme calculable dans ce script`);
    }
    const { kind, ...rest } = shape;
    if (kind === 'installation' && shape.probes.length !== entry.results.length) {
      throw new Error(
        `cas ${entry.id} : ${entry.results.length} résultats attendus dans le cahier`,
      );
    }
    if (kind === 'conversion' && entry.results.length !== 1) {
      throw new Error(`cas ${entry.id} : une conversion donne un seul résultat`);
    }
    // Intitulé et résultats attendus : recopiés du cahier, dans le même ordre.
    return { id: entry.id, title: entry.title, kind, ...rest, expected: entry.results };
  });
  const described = Object.keys(CASES).length;
  if (cases.length !== described) {
    throw new Error(`${described} cas décrits ici, ${cases.length} dans le cahier`);
  }
  return { tolerance: notebook.tolerance, cases };
}

const config = await prettier.resolveConfig(outputFile);
const text = await prettier.format(JSON.stringify(build(), null, 2), {
  ...config,
  filepath: outputFile,
});

if (process.argv.includes('--check')) {
  if (readFileSync(outputFile, 'utf8') !== text) {
    console.error('packages/content/data/reference-cases.json : fichier à régénérer');
    process.exit(1);
  }
  console.log('packages/content/data/reference-cases.json : à jour');
} else {
  writeFileSync(outputFile, text);
  console.log(`packages/content/data/reference-cases.json : ${notebook.cases.length} cas écrits`);
}
