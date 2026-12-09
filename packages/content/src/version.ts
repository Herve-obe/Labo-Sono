// Version du contenu : le champ « version » de packages/content/package.json, lu à la source pour
// que les deux ne puissent pas diverger.
import { version } from '../package.json';

export const CONTENT_VERSION: string = version;
