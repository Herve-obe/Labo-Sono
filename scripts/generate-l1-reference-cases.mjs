// Cahier des 50 cas de référence du lot L1 (PRD, section 11 : « 50 cas calculés à la main
// retrouvés à 0,1 dB près »).
//
// Ce script NE CONTIENT PAS le moteur et ne l'importe pas : il applique les formules une par une,
// comme on le ferait à la calculatrice, et écrit le détail de chaque calcul. Il sert à produire un
// cahier sans faute de frappe, que Hervé valide avant l'écriture du code. Les tests du moteur
// comparent ensuite le moteur aux résultats de ce cahier.
//
// Sorties : docs/lots/L1-cas-de-reference.md (à lire) et docs/lots/L1-cas-de-reference.json
// (résultats attendus, lus par les tests).
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// --- Constantes : uniquement des définitions et des valeurs du PRD (section 6) ---
const V_REF_DBU = 0.775; // 0 dBu = 0,775 V eff. (définition)
const V_REF_DBV = 1; // 0 dBV = 1 V eff. (définition)
const SPL_REF_1PA = 94; // 94 dB SPL = 1 Pa (PRD, section 6)
const ALIGNMENT_DBU_AT_0DBFS = 18; // -18 dBFS correspond à 0 dBu (EBU R 68, PRD section 6)

// --- Formules ---
const log20 = (ratio) => 20 * Math.log10(ratio);
const voltsToDbu = (volts) => log20(volts / V_REF_DBU);
const voltsToDbv = (volts) => log20(volts / V_REF_DBV);
const dbuToVolts = (dbu) => V_REF_DBU * 10 ** (dbu / 20);
const dbvToVolts = (dbv) => V_REF_DBV * 10 ** (dbv / 20);
const splToPascal = (spl) => 10 ** ((spl - SPL_REF_1PA) / 20);
const divider = (zSource, zLoad) => log20(zLoad / (zSource + zLoad));
const parallel = (...impedances) => 1 / impedances.reduce((sum, z) => sum + 1 / z, 0);

// --- Mise en forme française ---
const num = (value, digits = 2) => {
  const text = value.toFixed(digits).replace('.', ',');
  return text === `-${(0).toFixed(digits).replace('.', ',')}` ? text.slice(1) : text;
};
const signed = (value, digits = 2) => (value > 0 ? `+${num(value, digits)}` : num(value, digits));
// Second terme d'une addition : le signe est un opérateur, suivi d'une espace.
const term = (value, digits = 2) =>
  value < 0 ? `- ${num(-value, digits)}` : `+ ${num(value, digits)}`;
const ohm = (value) => {
  if (value >= 1e6) return `${num(value / 1e6, value % 1e6 === 0 ? 0 : 2)} MΩ`;
  if (value >= 1e3)
    return `${num(value / 1e3, Number.isInteger(value / 100) ? (value % 1e3 === 0 ? 0 : 1) : 2)} kΩ`;
  return `${num(value, Number.isInteger(value) ? 0 : 2)} Ω`;
};
const volts = (value) => (value < 0.1 ? `${num(value * 1e3, 3)} mV` : `${num(value, 4)} V`);

// Étapes rédigées, réutilisées par plusieurs cas.
const stepMic = (sensitivity, spl) => {
  const pascal = splToPascal(spl);
  const emf = (sensitivity / 1000) * pascal;
  const dbu = voltsToDbu(emf);
  return {
    dbu,
    lines: [
      `Pression : p = 10^((${num(spl, 0)} - 94) / 20) = ${num(pascal, 4)} Pa.`,
      `Tension à vide : e = ${num(sensitivity, 1)} mV/Pa × ${num(pascal, 4)} Pa = ${volts(emf)}.`,
      `Niveau à vide : 20 log(${num(emf, 6)} / 0,775) = ${signed(dbu)} dBu.`,
    ],
  };
};
const stepDivider = (zSource, zLoad, label = 'Pont diviseur') => {
  const loss = divider(zSource, zLoad);
  return {
    loss,
    line: `${label} : 20 log(${ohm(zLoad)} / (${ohm(zSource)} + ${ohm(zLoad)})) = ${signed(loss)} dB.`,
  };
};

const cases = [];
const add = (group, title, given, lines, result, model = null) => {
  cases.push({ id: cases.length + 1, group, title, given, lines, result, model });
};
const dbResult = (label, value, unit) => ({ label, value: Number(value.toFixed(4)), unit });

// ===== A. Conversions =====
const A = 'A. Conversions de niveaux';
{
  const v = 1.23;
  add(
    A,
    'Tension de référence de la ligne professionnelle',
    [`Tension : ${num(v, 2)} V eff. (valeur de référence d'usage pour +4 dBu).`],
    [
      `20 log(${num(v, 2)} / 0,775) = ${signed(voltsToDbu(v))} dBu.`,
      `La tension de référence de 1,23 V eff. correspond donc à +4 dBu ; la valeur exacte pour +4 dBu est ${volts(dbuToVolts(4))}.`,
    ],
    dbResult('Niveau', voltsToDbu(v), 'dBu'),
  );
}
{
  const dbu = voltsToDbu(dbvToVolts(-10));
  add(
    A,
    'Niveau grand public en dBu',
    ['Niveau : -10 dBV.'],
    [
      `Tension : 1 V × 10^(-10 / 20) = ${volts(dbvToVolts(-10))}.`,
      `20 log(${num(dbvToVolts(-10), 4)} / 0,775) = ${signed(dbu)} dBu.`,
    ],
    dbResult('Niveau', dbu, 'dBu'),
  );
}
{
  const v = 2;
  add(
    A,
    'Tension de 2 V vers dBu',
    ['Tension : 2 V eff.'],
    [`20 log(2 / 0,775) = ${signed(voltsToDbu(v))} dBu.`],
    dbResult('Niveau', voltsToDbu(v), 'dBu'),
  );
}
{
  const v = dbuToVolts(4);
  add(
    A,
    'Niveau professionnel en dBV',
    ['Niveau : +4 dBu.'],
    [
      `Tension : 0,775 V × 10^(4 / 20) = ${volts(v)}.`,
      `20 log(${num(v, 4)} / 1) = ${signed(voltsToDbv(v))} dBV.`,
    ],
    dbResult('Niveau', voltsToDbv(v), 'dBV'),
  );
}
add(
  A,
  "Niveau d'alignement en numérique",
  ['Niveau analogique : 0 dBu.', 'Alignement : -18 dBFS correspond à 0 dBu.'],
  ['Niveau numérique correspondant : 0 - 18 = -18,00 dBFS.'],
  dbResult('Niveau', 0 - ALIGNMENT_DBU_AT_0DBFS, 'dBFS'),
);
add(
  A,
  'Niveau professionnel en numérique',
  ['Niveau analogique : +4 dBu.', 'Alignement : -18 dBFS correspond à 0 dBu.'],
  ['Niveau numérique correspondant : 4 - 18 = -14,00 dBFS.'],
  dbResult('Niveau', 4 - ALIGNMENT_DBU_AT_0DBFS, 'dBFS'),
);
{
  const dbu = voltsToDbu(dbvToVolts(-10));
  add(
    A,
    'Niveau grand public en numérique',
    ['Niveau analogique : -10 dBV.', 'Alignement : -18 dBFS correspond à 0 dBu.'],
    [
      `-10 dBV = ${signed(dbu)} dBu (cas 2).`,
      `Niveau numérique correspondant : ${signed(dbu)} - 18 = ${signed(dbu - 18)} dBFS.`,
    ],
    dbResult('Niveau', dbu - 18, 'dBFS'),
  );
}
add(
  A,
  'Conversion numérique vers analogique',
  ['Niveau numérique : -6 dBFS.', 'Alignement : -18 dBFS correspond à 0 dBu.'],
  ['Niveau analogique correspondant : -6 + 18 = +12,00 dBu.'],
  dbResult('Niveau', -6 + ALIGNMENT_DBU_AT_0DBFS, 'dBu'),
);

// ===== B. Microphone à vide =====
const B = 'B. Niveau de sortie à vide d’un microphone';
const micCase = (title, sensitivity, spl, extraGiven = []) => {
  const mic = stepMic(sensitivity, spl);
  add(
    B,
    title,
    [
      `Sensibilité : ${num(sensitivity, 1)} mV/Pa.`,
      `Niveau acoustique à la capsule : ${num(spl, 0)} dB SPL.`,
      ...extraGiven,
    ],
    mic.lines,
    dbResult('Niveau à vide', mic.dbu, 'dBu'),
  );
};
micCase('Exemple du PRD', 2, 94);
micCase('Même micro, 20 dB de plus', 2, 114);
micCase('Micro dynamique, source faible', 1.5, 74);
micCase('Micro statique', 25, 94);
micCase('Micro à ruban', 0.5, 94);
micCase('Micro dynamique, niveau très fort', 4, 130);
{
  const mean = stepMic(2, 86);
  const peak = stepMic(2, 100);
  add(
    B,
    'Niveau moyen et niveau de crête',
    [
      'Sensibilité : 2,0 mV/Pa.',
      'Niveau acoustique moyen à la capsule : 86 dB SPL.',
      'Facteur de crête de la source : 14 dB.',
    ],
    [
      'Niveau acoustique de crête : 86 + 14 = 100 dB SPL.',
      ...peak.lines.map((line) => `Crête. ${line}`),
      `Niveau moyen : ${signed(peak.dbu)} - 14 = ${signed(mean.dbu)} dBu.`,
    ],
    dbResult('Niveau de crête à vide', peak.dbu, 'dBu'),
  );
}
{
  const gain = -log20(0.1 / 1);
  const mic = stepMic(2, 60 + gain);
  add(
    B,
    'Effet de la distance',
    ['Sensibilité : 2,0 mV/Pa.', 'Source : 60 dB SPL à 1 m.', 'Distance de la capsule : 0,10 m.'],
    [
      `Loi en 1/r : 60 - 20 log(0,10 / 1) = 60 + ${num(gain)} = ${num(60 + gain, 0)} dB SPL à la capsule.`,
      ...mic.lines,
    ],
    dbResult('Niveau à vide', mic.dbu, 'dBu'),
    'distance',
  );
}

// ===== C. Impédance =====
const C = 'C. Pont diviseur entre impédance de source et impédance de charge';
const divCase = (title, zSource, zLoad, sourceLabel, loadLabel) => {
  const step = stepDivider(zSource, zLoad);
  add(
    C,
    title,
    [`${sourceLabel} : ${ohm(zSource)}.`, `${loadLabel} : ${ohm(zLoad)}.`],
    [step.line],
    dbResult('Perte', step.loss, 'dB'),
  );
};
divCase('Micro sur la charge minimale', 200, 1000, 'Impédance du micro', "Impédance d'entrée");
divCase('Micro sur une entrée micro', 150, 2000, 'Impédance du micro', "Impédance d'entrée");
divCase(
  'Micro sur une entrée micro de 3 kΩ',
  200,
  3000,
  'Impédance du micro',
  "Impédance d'entrée",
);
divCase(
  'Sortie ligne sur une entrée ligne',
  100,
  10000,
  'Impédance de sortie',
  "Impédance d'entrée",
);
divCase(
  'Guitare passive sur une entrée ligne',
  10000,
  10000,
  "Impédance de l'instrument",
  "Impédance d'entrée",
);
divCase(
  'Guitare passive sur une entrée instrument',
  10000,
  1000000,
  "Impédance de l'instrument",
  "Impédance d'entrée",
);
divCase(
  'Guitare passive sur une entrée micro',
  10000,
  2000,
  "Impédance de l'instrument",
  "Impédance d'entrée",
);
{
  const zLoad = parallel(2000, 2000);
  const step = stepDivider(200, zLoad);
  add(
    C,
    'Un micro sur deux entrées en parallèle',
    ['Impédance du micro : 200 Ω.', 'Deux entrées de 2 kΩ en parallèle (câble en Y).'],
    [`Charge : 1 / (1 / 2000 + 1 / 2000) = ${ohm(zLoad)}.`, step.line],
    dbResult('Perte', step.loss, 'dB'),
  );
}
{
  const zLoad = parallel(1500, 1500, 1500);
  const step = stepDivider(150, zLoad);
  add(
    C,
    'Un micro sur trois entrées en parallèle',
    ['Impédance du micro : 150 Ω.', 'Trois entrées de 1,5 kΩ en parallèle.'],
    [`Charge : 1 / (3 / 1500) = ${ohm(zLoad)}.`, step.line],
    dbResult('Perte', step.loss, 'dB'),
  );
}
divCase('Source et charge égales', 600, 600, 'Impédance de sortie', "Impédance d'entrée");

// ===== D. Chaînes micro, entrée, gain =====
const D = 'D. Chaînes micro, entrée et gain';
{
  const mic = stepMic(2, 94);
  const div = stepDivider(200, 2000);
  const atInput = mic.dbu + div.loss;
  add(
    D,
    'Micro, entrée et gain de 40 dB',
    ['Micro : 2,0 mV/Pa, 200 Ω, 94 dB SPL à la capsule.', 'Entrée micro : 2 kΩ.', 'Gain : +40 dB.'],
    [
      ...mic.lines,
      div.line,
      `Niveau à l'entrée : ${signed(mic.dbu)} ${term(div.loss)} = ${signed(atInput)} dBu.`,
      `Après le gain : ${signed(atInput)} + 40 = ${signed(atInput + 40)} dBu.`,
    ],
    dbResult('Niveau après le gain', atInput + 40, 'dBu'),
  );
  add(
    D,
    'Gain nécessaire pour atteindre 0 dBu',
    ['Même chaîne que le cas précédent.', 'Cible : 0 dBu après le gain.'],
    [
      `Niveau à l'entrée : ${signed(atInput)} dBu (cas précédent).`,
      `Gain : 0 - (${signed(atInput)}) = ${num(-atInput)} dB.`,
    ],
    dbResult('Gain', -atInput, 'dB'),
  );
}
{
  const mic = stepMic(2, 104);
  const div = stepDivider(150, 3000);
  const atInput = mic.dbu + div.loss;
  add(
    D,
    'Voix forte, gain de 30 dB',
    [
      'Micro : 2,0 mV/Pa, 150 Ω, 104 dB SPL à la capsule.',
      'Entrée micro : 3 kΩ.',
      'Gain : +30 dB.',
    ],
    [
      ...mic.lines,
      div.line,
      `Niveau à l'entrée : ${signed(atInput)} dBu.`,
      `Après le gain : ${signed(atInput)} + 30 = ${signed(atInput + 30)} dBu.`,
    ],
    dbResult('Niveau après le gain', atInput + 30, 'dBu'),
  );
}
{
  const mic = stepMic(25, 120);
  const div = stepDivider(50, 2000);
  const atInput = mic.dbu + div.loss;
  add(
    D,
    'Micro statique sur une source forte, atténuateur de 20 dB',
    [
      'Micro : 25,0 mV/Pa, 50 Ω, 120 dB SPL à la capsule.',
      'Entrée micro : 2 kΩ.',
      'Atténuateur (pad) : -20 dB. Gain : +20 dB.',
    ],
    [
      ...mic.lines,
      div.line,
      `Niveau à l'entrée : ${signed(atInput)} dBu.`,
      `Après l'atténuateur : ${signed(atInput)} - 20 = ${signed(atInput - 20)} dBu.`,
      `Après le gain : ${signed(atInput - 20)} + 20 = ${signed(atInput)} dBu.`,
    ],
    dbResult('Niveau après le gain', atInput, 'dBu'),
  );
}
{
  const mic = stepMic(0.5, 94);
  const div = stepDivider(300, 1500);
  const atInput = mic.dbu + div.loss;
  add(
    D,
    'Micro à ruban, gain de 60 dB',
    [
      'Micro : 0,5 mV/Pa, 300 Ω, 94 dB SPL à la capsule.',
      'Entrée micro : 1,5 kΩ.',
      'Gain : +60 dB.',
    ],
    [
      ...mic.lines,
      div.line,
      `Niveau à l'entrée : ${signed(atInput)} dBu.`,
      `Après le gain : ${signed(atInput)} + 60 = ${signed(atInput + 60)} dBu.`,
    ],
    dbResult('Niveau après le gain', atInput + 60, 'dBu'),
  );
}
{
  const mic = stepMic(2, 94);
  const div = stepDivider(200, 2000);
  const afterGain = mic.dbu + div.loss + 45;
  add(
    D,
    'Micro, gain et conversion en numérique',
    [
      'Micro : 2,0 mV/Pa, 200 Ω, 94 dB SPL à la capsule.',
      'Entrée micro : 2 kΩ. Gain : +45 dB.',
      'Alignement : -18 dBFS correspond à 0 dBu.',
    ],
    [
      `Niveau à l'entrée : ${signed(mic.dbu + div.loss)} dBu (cas 27).`,
      `Après le gain : ${signed(mic.dbu + div.loss)} + 45 = ${signed(afterGain)} dBu.`,
      `Niveau numérique correspondant : ${signed(afterGain)} - 18 = ${signed(afterGain - 18)} dBFS.`,
    ],
    dbResult('Niveau', afterGain - 18, 'dBFS'),
  );
}
{
  const mic = stepMic(2, 108);
  const div = stepDivider(200, 2000);
  const atInput = mic.dbu + div.loss;
  const target = -12 + ALIGNMENT_DBU_AT_0DBFS;
  add(
    D,
    'Gain pour une crête à -12 dBFS',
    [
      'Micro : 2,0 mV/Pa, 200 Ω.',
      'Niveau acoustique moyen : 94 dB SPL ; facteur de crête : 14 dB.',
      'Entrée micro : 2 kΩ. Cible : crête à -12 dBFS.',
    ],
    [
      'Niveau acoustique de crête : 94 + 14 = 108 dB SPL.',
      ...mic.lines.map((line) => `Crête. ${line}`),
      div.line,
      `Crête à l'entrée : ${signed(atInput)} dBu.`,
      `Cible analogique correspondante : -12 + 18 = ${signed(target)} dBu.`,
      `Gain : ${signed(target)} - (${signed(atInput)}) = ${num(target - atInput)} dB.`,
    ],
    dbResult('Gain', target - atInput, 'dB'),
  );
}
{
  const source = voltsToDbu(dbvToVolts(-10));
  const div = stepDivider(1000, 10000);
  const atInput = source + div.loss;
  add(
    D,
    'Lecteur grand public sur une entrée ligne',
    ['Source : -10 dBV à vide, impédance de sortie 1 kΩ.', 'Entrée ligne : 10 kΩ. Gain : +12 dB.'],
    [
      `-10 dBV = ${signed(source)} dBu (cas 2).`,
      div.line,
      `Niveau à l'entrée : ${signed(atInput)} dBu.`,
      `Après le gain : ${signed(atInput)} + 12 = ${signed(atInput + 12)} dBu.`,
    ],
    dbResult('Niveau après le gain', atInput + 12, 'dBu'),
  );
}

// ===== E. Boîte de direct =====
const E = 'E. Boîte de direct';
const transformerLines = (ratio) =>
  `Transformateur ${ratio}:1 : -20 log(${ratio}) = ${signed(-log20(ratio))} dB.`;
add(
  E,
  'DI passive de rapport 12:1',
  ['Transformateur abaisseur de rapport 12:1, supposé idéal.'],
  [transformerLines(12)],
  dbResult('Gain en tension', -log20(12), 'dB'),
  'transformateur',
);
add(
  E,
  'DI passive de rapport 10:1',
  ['Transformateur abaisseur de rapport 10:1, supposé idéal.'],
  [transformerLines(10)],
  dbResult('Gain en tension', -log20(10), 'dB'),
  'transformateur',
);
const passiveDiCase = (title, sourceDbu, zSource, ratio, zPreamp, gain, sourceLabel) => {
  const reflected = ratio * ratio * zPreamp;
  const div = stepDivider(zSource, reflected, "Pont diviseur à l'entrée de la DI");
  const atPrimary = sourceDbu + div.loss;
  const atSecondary = atPrimary - log20(ratio);
  const lines = [
    `Impédance vue par l'instrument : ${ratio}² × ${ohm(zPreamp)} = ${ohm(reflected)}.`,
    div.line,
    `Niveau au primaire : ${signed(sourceDbu)} ${term(div.loss)} = ${signed(atPrimary)} dBu.`,
    transformerLines(ratio),
    `Niveau à l'entrée micro : ${signed(atPrimary)} ${term(-log20(ratio))} = ${signed(atSecondary)} dBu.`,
  ];
  const given = [
    `${sourceLabel} : ${signed(sourceDbu)} dBu à vide, ${ohm(zSource)}.`,
    `DI passive : transformateur ${ratio}:1, supposé idéal.`,
    `Entrée micro : ${ohm(zPreamp)}.`,
  ];
  if (gain === null) {
    add(
      E,
      title,
      given,
      lines,
      dbResult("Niveau à l'entrée micro", atSecondary, 'dBu'),
      'transformateur',
    );
  } else {
    given.push(`Gain : +${gain} dB.`);
    lines.push(
      `Après le gain : ${signed(atSecondary)} + ${gain} = ${signed(atSecondary + gain)} dBu.`,
    );
    add(
      E,
      title,
      given,
      lines,
      dbResult('Niveau après le gain', atSecondary + gain, 'dBu'),
      'transformateur',
    );
  }
  return atSecondary;
};
passiveDiCase(
  'Guitare passive, DI passive, entrée micro de 1,5 kΩ',
  -20,
  10000,
  12,
  1500,
  40,
  'Guitare',
);
passiveDiCase(
  'Guitare passive, DI passive, entrée micro de 1 kΩ',
  -20,
  10000,
  12,
  1000,
  null,
  'Guitare',
);
{
  const dIn = stepDivider(10000, 1000000, "Pont diviseur à l'entrée de la DI");
  const dOut = stepDivider(150, 2000, 'Pont diviseur en sortie de la DI');
  const out = -20 + dIn.loss + dOut.loss;
  add(
    E,
    'Guitare passive, DI active',
    [
      'Guitare : -20 dBu à vide, 10 kΩ.',
      'DI active : entrée 1 MΩ, gain 0 dB, sortie 150 Ω.',
      'Entrée micro : 2 kΩ.',
    ],
    [
      dIn.line,
      `Niveau dans la DI : -20 ${term(dIn.loss)} = ${signed(-20 + dIn.loss)} dBu.`,
      dOut.line,
      `Niveau à l'entrée micro : ${signed(-20 + dIn.loss)} ${term(dOut.loss)} = ${signed(out)} dBu.`,
    ],
    dbResult("Niveau à l'entrée micro", out, 'dBu'),
  );
}
{
  const dIn = stepDivider(100, 1000000, "Pont diviseur à l'entrée de la DI");
  const dOut = stepDivider(150, 1500, 'Pont diviseur en sortie de la DI');
  const out = 4 + dIn.loss - 20 + dOut.loss;
  add(
    E,
    'Clavier, DI active avec atténuateur',
    [
      'Clavier : +4 dBu à vide, 100 Ω.',
      'DI active : entrée 1 MΩ, atténuateur -20 dB, sortie 150 Ω.',
      'Entrée micro : 1,5 kΩ.',
    ],
    [
      dIn.line,
      `Après l'atténuateur : 4 - ${num(Math.abs(dIn.loss))} - 20 = ${signed(4 + dIn.loss - 20)} dBu.`,
      dOut.line,
      `Niveau à l'entrée micro : ${signed(4 + dIn.loss - 20)} ${term(dOut.loss)} = ${signed(out)} dBu.`,
    ],
    dbResult("Niveau à l'entrée micro", out, 'dBu'),
  );
}

// ===== F. Montages en parallèle et répartition =====
const F = 'F. Sorties en parallèle et répartition';
{
  const load = parallel(100, 10000);
  const step = stepDivider(100, load);
  add(
    F,
    'Deux sorties identiques en parallèle',
    ['Deux sorties ligne de 100 Ω reliées ensemble (câble en Y).', 'Entrée ligne : 10 kΩ.'],
    [
      `Chaque sortie débite dans l'autre sortie en parallèle avec l'entrée : 1 / (1 / 100 + 1 / 10000) = ${ohm(load)}.`,
      step.line,
      'Chaque signal arrive affaibli de cette valeur. Le moteur signale le défaut « deux sorties en parallèle ».',
    ],
    dbResult('Perte sur chaque signal', step.loss, 'dB'),
    'parallele',
  );
}
{
  const load1 = parallel(1000, 10000);
  const load2 = parallel(100, 10000);
  const s1 = stepDivider(100, load1, 'Signal de la sortie de 100 Ω');
  const s2 = stepDivider(1000, load2, 'Signal de la sortie de 1 kΩ');
  add(
    F,
    'Deux sorties différentes en parallèle',
    ['Une sortie de 100 Ω et une sortie de 1 kΩ reliées ensemble.', 'Entrée ligne : 10 kΩ.'],
    [
      `Charge vue par la sortie de 100 Ω : 1 / (1 / 1000 + 1 / 10000) = ${ohm(load1)}.`,
      s1.line,
      `Charge vue par la sortie de 1 kΩ : 1 / (1 / 100 + 1 / 10000) = ${ohm(load2)}.`,
      s2.line,
      'La sortie de plus faible impédance domine. Le moteur signale le défaut.',
    ],
    dbResult('Perte sur le signal de la sortie de 1 kΩ', s2.loss, 'dB'),
    'parallele',
  );
  cases[cases.length - 1].extra = [
    dbResult('Perte sur le signal de la sortie de 100 Ω', s1.loss, 'dB'),
  ];
}
{
  const load = parallel(2000, 2000);
  const step = stepDivider(200, load);
  add(
    F,
    'Splitter passif à transformateur 1:1',
    [
      'Micro : 200 Ω.',
      'Splitter passif : une sortie directe et une sortie isolée par un transformateur 1:1, supposé idéal.',
      'Chaque sortie alimente une entrée micro de 2 kΩ.',
    ],
    [
      'La sortie isolée ramène au primaire 1² × 2 kΩ = 2 kΩ.',
      `Charge du micro : 1 / (1 / 2000 + 1 / 2000) = ${ohm(load)}.`,
      step.line,
      'Les deux consoles reçoivent le même niveau.',
    ],
    dbResult('Perte sur chaque sortie', step.loss, 'dB'),
    'transformateur',
  );
}
{
  const source = voltsToDbu(dbvToVolts(-10));
  const out = passiveDiCase(
    'Lecteur grand public, DI passive',
    Number(source.toFixed(10)),
    1000,
    12,
    1500,
    null,
    'Lecteur (-10 dBV)',
  );
  cases[cases.length - 1].group = F;
  void out;
}

// ===== G. Numérique, crête, chaînes complètes =====
const G = 'G. Numérique, crêtes et chaînes complètes';
add(
  G,
  'Écrêtage du convertisseur',
  [
    'Niveau analogique à l’entrée du convertisseur : +20 dBu.',
    'Alignement : -18 dBFS correspond à 0 dBu ; 0 dBFS correspond donc à +18 dBu.',
  ],
  [
    'Niveau numérique correspondant : 20 - 18 = +2,00 dBFS, au-dessus de la pleine échelle.',
    'Le signal est écrêté : le niveau est borné à 0 dBFS et le port passe à l’état « saturation ».',
  ],
  dbResult('Niveau', 0, 'dBFS'),
);
{
  const mic = stepMic(2, 108);
  const div = stepDivider(200, 2000);
  const peak = mic.dbu + div.loss + 50;
  add(
    G,
    'Crête en numérique après un gain de 50 dB',
    [
      'Micro : 2,0 mV/Pa, 200 Ω.',
      'Niveau acoustique de crête : 108 dB SPL.',
      'Entrée micro : 2 kΩ. Gain : +50 dB.',
    ],
    [
      `Crête à l'entrée : ${signed(mic.dbu + div.loss)} dBu (cas 33).`,
      `Après le gain : ${signed(mic.dbu + div.loss)} + 50 = ${signed(peak)} dBu.`,
      `Niveau numérique correspondant : ${signed(peak)} - 18 = ${signed(peak - 18)} dBFS.`,
    ],
    dbResult('Niveau de crête', peak - 18, 'dBFS'),
  );
  const meanMic = stepMic(2, 94);
  const mean = meanMic.dbu + div.loss + 50;
  add(
    G,
    'Niveau moyen de la même chaîne',
    ['Même chaîne que le cas précédent.', 'Niveau acoustique moyen : 94 dB SPL.'],
    [
      `Niveau moyen à l'entrée : ${signed(meanMic.dbu + div.loss)} dBu (cas 27).`,
      `Après le gain : ${signed(meanMic.dbu + div.loss)} + 50 = ${signed(mean)} dBu.`,
      `Niveau numérique correspondant : ${signed(mean)} - 18 = ${signed(mean - 18)} dBFS.`,
    ],
    dbResult('Niveau moyen', mean - 18, 'dBFS'),
  );
}
{
  const div = stepDivider(100, 10000);
  const out = -20 + 18 + div.loss;
  add(
    G,
    'Sortie analogique d’un appareil numérique',
    ['Niveau numérique : -20 dBFS.', 'Sortie ligne : 100 Ω. Entrée suivante : 10 kΩ.'],
    [
      'Niveau analogique correspondant : -20 + 18 = -2,00 dBu à vide.',
      div.line,
      `Niveau à l'entrée suivante : -2,00 ${term(div.loss)} = ${signed(out)} dBu.`,
    ],
    dbResult('Niveau', out, 'dBu'),
  );
}
{
  const gain = -log20(0.05);
  const spl = 120 + gain;
  const pascal = splToPascal(spl);
  const emf = 0.0015 * pascal;
  const dbu = voltsToDbu(emf);
  add(
    G,
    'Caisse claire en proximité',
    ['Source : crête de 120 dB SPL à 1 m.', 'Micro dynamique : 1,5 mV/Pa, à 0,05 m.'],
    [
      `Loi en 1/r : 120 - 20 log(0,05 / 1) = 120 + ${num(gain)} = ${num(spl)} dB SPL à la capsule.`,
      `Pression : p = 10^((${num(spl)} - 94) / 20) = ${num(pascal, 1)} Pa.`,
      `Tension à vide : 1,5 mV/Pa × ${num(pascal, 1)} Pa = ${volts(emf)}.`,
      `Niveau à vide : 20 log(${num(emf, 4)} / 0,775) = ${signed(dbu)} dBu.`,
      'Un micro dynamique en proximité sort ici un niveau proche du niveau ligne.',
    ],
    dbResult('Niveau de crête à vide', dbu, 'dBu'),
    'distance',
  );
}
{
  const ratio = 12;
  const reflected = ratio * ratio * 2000;
  const div = stepDivider(10000, reflected, "Pont diviseur à l'entrée de la DI");
  const atPrimary = -20 + div.loss;
  const atInput = atPrimary - log20(ratio);
  const afterGain = atInput + 35;
  add(
    G,
    'Chaîne complète : guitare, DI passive, multipaire, gain, convertisseur',
    [
      'Guitare : -20 dBu à vide, 10 kΩ.',
      'DI passive 12:1, supposée idéale. Multipaire : sans perte en V1.',
      'Entrée micro : 2 kΩ. Gain : +35 dB. Alignement : -18 dBFS correspond à 0 dBu.',
    ],
    [
      `Impédance vue par la guitare : 12² × 2 kΩ = ${ohm(reflected)}.`,
      div.line,
      `Niveau au primaire : ${signed(atPrimary)} dBu.`,
      transformerLines(ratio),
      `Niveau à l'entrée micro : ${signed(atInput)} dBu.`,
      `Après le gain : ${signed(atInput)} + 35 = ${signed(afterGain)} dBu.`,
      `Niveau numérique correspondant : ${signed(afterGain)} - 18 = ${signed(afterGain - 18)} dBFS.`,
    ],
    dbResult('Niveau', afterGain - 18, 'dBFS'),
    'transformateur',
  );
}

if (cases.length !== 50) {
  throw new Error(`Le cahier doit compter 50 cas : il en compte ${cases.length}.`);
}

// --- Écriture ---
const MODEL_NOTES = {
  distance:
    'Modèle validé par Hervé le 14/12/2026 (réponse G) : loi en 1/r appliquée entre la source et la capsule (champ libre).',
  transformateur:
    'Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport).',
  parallele:
    'Modèle validé par Hervé le 14/12/2026 (réponse G) : chaque sortie est une source de tension en série avec son impédance (théorème de Millman).',
};

const md = [];
md.push('# Lot L1 : cahier des 50 cas de référence');
md.push('');
md.push(
  "Critère d'acceptation du PRD (section 11) : « 50 cas calculés à la main retrouvés à 0,1 dB près ».",
);
md.push('');
md.push(
  '**Statut : validé par Hervé le 14/12/2026 (D-028), avec deux corrections de rédaction intégrées : tension de référence de 1,23 V eff. au cas 1, et « correspond à » entre niveau analogique et niveau numérique.**',
);
md.push('');
md.push(
  "Chaque cas donne les données, le calcul pas à pas et le résultat attendu. Le moteur devra retrouver chaque résultat à 0,1 dB près. Les calculs sont posés un par un par `scripts/generate-l1-reference-cases.mjs`, qui n'utilise pas le moteur : il applique les formules ci-dessous comme à la calculatrice et évite les fautes de frappe.",
);
md.push('');
md.push('## Formules et conventions');
md.push('');
md.push('| Grandeur | Formule | Origine |');
md.push('| --- | --- | --- |');
md.push('| Niveau en dBu | 20 log(U / 0,775 V) | Définition (PRD, section 6) |');
md.push('| Niveau en dBV | 20 log(U / 1 V) | Définition (PRD, section 6) |');
md.push(
  '| Pression acoustique | p = 10^((L - 94) / 20) Pa, avec 94 dB SPL = 1 Pa | PRD, section 6 |',
);
md.push("| Tension à vide d'un micro | e = sensibilité × p | PRD, section 6 |");
md.push(
  "| Alignement numérique | -18 dBFS correspond à 0 dBu ; le niveau numérique correspondant à un niveau analogique s'obtient en lui retranchant 18 dB | EBU R 68 (PRD, section 6) |",
);
md.push('| Pont diviseur | perte = 20 log(Zc / (Zs + Zc)) | Décision D-023 |');
md.push("| Charges en parallèle | Zc = 1 / (1 / Z1 + 1 / Z2 + ...) | Loi d'Ohm |");
md.push('| Gain, atténuateur | addition des décibels | |');
md.push(
  '| Loi de distance | L(d) = L(1 m) - 20 log(d / 1 m) | Champ libre ; modèle validé par Hervé le 14/12/2026 (réponse G) |',
);
md.push(
  '| Transformateur idéal n:1 | tension divisée par n ; impédance ramenée au primaire = n² × charge | Modèle validé par Hervé le 14/12/2026 (réponse G) |',
);
md.push('');
md.push(
  'Conventions : les niveaux des sources et des micros sont donnés **à vide** (sans charge) ; la perte due à la charge est calculée par le pont diviseur. Les câbles et les multipaires sont sans perte en V1 (PRD, section 4). Les résultats sont arrondis à 0,01 dB ; les valeurs intermédiaires affichées sont arrondies, le calcul garde toute la précision.',
);
md.push('');
md.push(
  "Un niveau analogique (en dBu) et un niveau numérique (en dBFS) ne sont pas égaux : ce sont deux grandeurs différentes, que l'alignement fait correspondre. Le cahier écrit donc « correspond à », jamais « = », entre les deux domaines.",
);
md.push('');
md.push(
  "Les valeurs d'appareils utilisées ici (sensibilités, impédances, rapports) sont des **données de test** : elles servent à vérifier les formules et ne décrivent pas le catalogue. Les valeurs du catalogue sont proposées dans `docs/lots/L1-hypotheses.md`.",
);
md.push('');
let currentGroup = '';
for (const item of cases) {
  if (item.group !== currentGroup) {
    currentGroup = item.group;
    md.push(`## ${currentGroup}`);
    md.push('');
  }
  md.push(`### Cas ${item.id} : ${item.title}`);
  md.push('');
  md.push('Données :');
  md.push('');
  for (const line of item.given) md.push(`- ${line}`);
  md.push('');
  md.push('Calcul :');
  md.push('');
  item.lines.forEach((line, index) => md.push(`${index + 1}. ${line}`));
  md.push('');
  const results = [item.result, ...(item.extra ?? [])];
  for (const result of results) {
    md.push(
      `**Résultat attendu : ${result.label} = ${result.unit === 'dB' ? num(result.value) : signed(result.value)} ${result.unit}**`,
    );
    md.push('');
  }
  if (item.model !== null) {
    md.push(`_${MODEL_NOTES[item.model]}_`);
    md.push('');
  }
}
md.push('## Récapitulatif');
md.push('');
md.push('| Cas | Intitulé | Résultat attendu |');
md.push('| --- | --- | --- |');
for (const item of cases) {
  const results = [item.result, ...(item.extra ?? [])]
    .map(
      (result) =>
        `${result.unit === 'dB' ? num(result.value) : signed(result.value)} ${result.unit}`,
    )
    .join(' ; ');
  md.push(`| ${item.id} | ${item.title} | ${results} |`);
}
md.push('');

writeFileSync(path.join(ROOT, 'docs/lots/L1-cas-de-reference.md'), md.join('\n'), 'utf8');
writeFileSync(
  path.join(ROOT, 'docs/lots/L1-cas-de-reference.json'),
  `${JSON.stringify(
    {
      tolerance: { value: 0.1, unit: 'dB' },
      cases: cases.map((item) => ({
        id: item.id,
        group: item.group,
        title: item.title,
        given: item.given,
        model: item.model,
        results: [item.result, ...(item.extra ?? [])],
      })),
    },
    null,
    2,
  )}\n`,
  'utf8',
);
console.log(`Cahier écrit : ${cases.length} cas.`);
