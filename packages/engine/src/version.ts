// Version du moteur.
//
// Elle doit rester égale au champ « version » de packages/engine/package.json. Le moteur ne lit
// aucun fichier hors de src/ : la valeur est donc recopiée ici, et le test d'acceptation
// (tests/engine.test.ts) échoue si les deux divergent.
export const ENGINE_VERSION: string = '0.1.0';
