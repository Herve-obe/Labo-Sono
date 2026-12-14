// Erreurs levées volontairement par le moteur.
//
// Leur message est en français et peut être montré tel quel à l'utilisateur. Le protocole du
// Worker s'en sert pour distinguer une erreur prévue (référence inconnue, valeur inutilisable)
// d'une panne de lecture de données mal formées, dont le message ne serait pas en français.
export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineError';
  }
}

// Écrit un nombre à la française sans l'arrondir, pour citer telle quelle une valeur refusée.
export function formatExactNumber(value: number): string {
  return String(value).replace('.', ',');
}

// Écrit un nombre à la française : virgule décimale, deux décimales au plus.
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}
