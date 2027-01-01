// Sauvegarde locale du document (PRD, section 10 ; contrat du lot L2, partie 9.3, point 13) :
// base IndexedDB « labo-sono » en version 1, magasin d'objets « state », clé « document ». La
// valeur est le texte JSON.stringify(document), tel que le moteur a rendu le document. Ni le
// cadrage ni la sélection ne sont sauvegardés.
//
// Rien n'est rattrapé ici : une base qui ne s'ouvre pas ou une écriture refusée rejette la
// promesse, et c'est la vue qui le dit (point 14). La connexion est ouverte pour chaque lecture ou
// écriture, puis refermée : aucune connexion ne reste ouverte entre deux gestes.
import type { ProjectDocument } from '@labo-sono/engine';

const DATABASE_NAME = 'labo-sono';
const DATABASE_VERSION = 1;
const STORE_NAME = 'state';
const DOCUMENT_KEY = 'document';

// Nom du fichier exporté.
export const EXPORT_FILE_NAME = 'labo-sono-plateau.json';

// État de la sauvegarde du document présent (contrat, partie 9.3, point 14).
export type SaveState = 'pending' | 'saved' | 'failed';

function failure(error: DOMException | null, fallback: string): Error {
  return error ?? new Error(fallback);
}

// Ouvre la base, et crée son magasin à la première ouverture. Un appel à « open » qui lève une
// exception (stockage interdit par le navigateur, par exemple) rejette la promesse comme un
// événement « error ».
function openDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(failure(request.error, "La base locale n'a pas pu être ouverte."));
    };
  });
}

async function withDatabase<T>(task: (database: IDBDatabase) => Promise<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await task(database);
  } finally {
    database.close();
  }
}

// Valeur sauvegardée, telle qu'elle est dans la base : un texte, ou « undefined » s'il n'y a rien.
export function readSavedValue(): Promise<unknown> {
  return withDatabase(
    (database) =>
      new Promise<unknown>((resolve, reject) => {
        const request = database
          .transaction(STORE_NAME, 'readonly')
          .objectStore(STORE_NAME)
          .get(DOCUMENT_KEY);
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(failure(request.error, "La sauvegarde locale n'a pas pu être lue."));
        };
      }),
  );
}

// Écrit le document. La promesse est tenue quand la transaction est terminée : le texte est alors
// dans la base.
export function writeSavedDocument(document: ProjectDocument): Promise<void> {
  const text = JSON.stringify(document);
  return withDatabase(
    (database) =>
      new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.oncomplete = () => {
          resolve();
        };
        transaction.onerror = () => {
          reject(failure(transaction.error, "La sauvegarde locale n'a pas pu être écrite."));
        };
        transaction.onabort = () => {
          reject(failure(transaction.error, 'La sauvegarde locale a été abandonnée.'));
        };
        transaction.objectStore(STORE_NAME).put(text, DOCUMENT_KEY);
      }),
  );
}

// Texte du fichier exporté : le document, en JSON indenté.
export function exportText(document: ProjectDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
