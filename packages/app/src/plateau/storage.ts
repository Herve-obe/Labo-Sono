// Sauvegarde locale du document (contrat du lot L2, partie 4.6) : une seule clé, le document tel
// que le moteur l'a rendu. Ni le cadrage ni la sélection ne sont sauvegardés.
import type { ProjectDocument } from '@labo-sono/engine';

export const STORAGE_KEY = 'labo-sono:document';

// Nom du fichier exporté.
export const EXPORT_FILE_NAME = 'labo-sono-plateau.json';

// Texte sauvegardé ; nul s'il n'y en a pas ou si le stockage du navigateur est indisponible.
export function readSavedText(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveDocument(document: ProjectDocument): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(document));
  } catch {
    // Stockage plein ou interdit : le plateau reste utilisable, sans sauvegarde.
  }
}

// Texte du fichier exporté : le document, en JSON indenté.
export function exportText(document: ProjectDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
