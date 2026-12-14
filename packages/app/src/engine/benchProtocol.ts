// Message provisoire du banc d'essai (lot L1, retiré au lot L2 avec le banc).
//
// Le protocole du moteur (contrat du lot L1, partie 2.9) ne propose aucune requête pour ses
// fonctions de conversion. Or 16 des 50 cas du cahier sont des suites de conversions, et le banc
// doit les faire calculer par le moteur, dans le Worker. Décision D-032 : le point d'entrée du
// Worker (src/worker) traite lui-même ce message provisoire, propre à l'application. Il appelle
// les fonctions de conversion exportées par le moteur, sans rien calculer d'autre. Le protocole du
// moteur n'est pas modifié ; le message disparaît avec le banc au lot L2.
import type { ConversionStep } from '@labo-sono/content';

// Suite de conversions à calculer. « id » apparie la réponse à sa requête, comme pour le moteur.
export interface BenchConversionRequest {
  id: number;
  type: 'bench-conversion';
  // Le résultat d'une étape devient le premier argument de la suivante (contrat, partie 3).
  steps: ConversionStep[];
}

// Résultat de la dernière étape. Un échec donne une réponse « error », comme pour le moteur.
export interface BenchConversionResponse {
  id: number;
  type: 'bench-conversion-result';
  value: number;
}
