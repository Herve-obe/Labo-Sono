// Pannes de la sauvegarde locale commandées par un parcours : écritures refusées, écriture retenue,
// première lecture en échec. Un script installé avant ceux de la page (page.addInitScript) enrobe
// les méthodes d'IndexedDB ; l'application n'est pas modifiée.
//
// À la différence d'une panne posée une fois pour toutes, celles-ci se lèvent et se retirent en
// cours de parcours : c'est ce qu'il faut pour voir « data-save » revenir de « failed » à « saved »
// (contrat du lot L2, partie 9.4, point 30).
import type { Page } from '@playwright/test';

interface StorageFaults {
  // Chaque « put » ou « add » lève une exception.
  refuseWrites: boolean;
  // Chaque transaction qui écrit reste ouverte : l'écriture n'aboutit pas, et n'échoue pas.
  holdWrites: boolean;
  // Appels à « put » ou « add » depuis le chargement de la page, refusés ou non.
  writes: number;
  // Lectures que le parcours a fait échouer depuis le chargement de la page.
  failedReads: number;
}

interface FaultyWindow {
  laboSonoStorageFaults?: StorageFaults;
}

// Drapeau gardé par le stockage de session : il survit au rechargement de la page, ce que l'état
// posé sur « window » ne fait pas.
const READ_FAILURE_FLAG = 'labo-sono-parcours:lecture-en-echec';

// Clé lue pour garder une transaction ouverte. Elle n'existe pas : la lecture rend « undefined ».
const HOLD_KEY = 'labo-sono-parcours:attente';

// À appeler avant d'ouvrir la page. Sans autre appel, rien ne change : les écritures sont comptées.
export async function watchStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ flag, holdKey }) => {
      const faults: StorageFaults = {
        refuseWrites: false,
        holdWrites: false,
        writes: 0,
        failedReads: 0,
      };
      (window as unknown as FaultyWindow).laboSonoStorageFaults = faults;
      const store = IDBObjectStore.prototype;
      const get = Reflect.get(store, 'get') as (...args: unknown[]) => IDBRequest;

      // Garde la transaction ouverte tant que l'écriture est retenue : une transaction IndexedDB
      // ne se termine pas tant qu'une requête y est en cours, et chaque lecture finie en lance
      // une autre. Dès que la retenue est levée, la chaîne s'arrête et la transaction se termine.
      const keepOpen = (target: IDBObjectStore): void => {
        if (!faults.holdWrites) {
          return;
        }
        const request = Reflect.apply(get, target, [holdKey]);
        request.onsuccess = () => {
          keepOpen(target);
        };
      };

      for (const name of ['put', 'add'] as const) {
        const write = Reflect.get(store, name) as (...args: unknown[]) => IDBRequest<IDBValidKey>;
        Reflect.set(
          store,
          name,
          function watchedWrite(this: IDBObjectStore, ...args: unknown[]): IDBRequest<IDBValidKey> {
            faults.writes += 1;
            if (faults.refuseWrites) {
              throw new DOMException('Écriture impossible (parcours).', 'QuotaExceededError');
            }
            const request = Reflect.apply(write, this, args);
            keepOpen(this);
            return request;
          },
        );
      }

      // Première lecture en échec, si le parcours l'a demandée avant ce chargement. Le drapeau est
      // retiré à l'échec : les lectures suivantes passent.
      let armed = false;
      try {
        armed = window.sessionStorage.getItem(flag) === 'armed';
      } catch {
        // Page sans stockage de session (page vide du navigateur) : rien à armer.
      }
      if (armed) {
        for (const name of ['get', 'getAll', 'openCursor'] as const) {
          const read = Reflect.get(store, name) as (...args: unknown[]) => IDBRequest;
          Reflect.set(
            store,
            name,
            function failingRead(this: IDBObjectStore, ...args: unknown[]): IDBRequest {
              if (window.sessionStorage.getItem(flag) === 'armed') {
                window.sessionStorage.removeItem(flag);
                faults.failedReads += 1;
                throw new DOMException('Lecture impossible (parcours).', 'UnknownError');
              }
              return Reflect.apply(read, this, args);
            },
          );
        }
      }
    },
    { flag: READ_FAILURE_FLAG, holdKey: HOLD_KEY },
  );
}

async function setFault(
  page: Page,
  name: 'refuseWrites' | 'holdWrites',
  value: boolean,
): Promise<void> {
  await page.evaluate(
    ({ fault, on }) => {
      const faults = (window as unknown as FaultyWindow).laboSonoStorageFaults;
      if (faults === undefined) {
        throw new Error('watchStorage doit être appelé avant l’ouverture de la page');
      }
      faults[fault] = on;
    },
    { fault: name, on: value },
  );
}

// Refuse, ou accepte de nouveau, chaque écriture dans la base.
export async function refuseWrites(page: Page, refuse: boolean): Promise<void> {
  await setFault(page, 'refuseWrites', refuse);
}

// Retient, ou laisse aboutir, les écritures dans la base.
export async function holdWrites(page: Page, hold: boolean): Promise<void> {
  await setFault(page, 'holdWrites', hold);
}

// Fait échouer la première lecture du prochain chargement de la page, et elle seule.
export async function failFirstReadAfterReload(page: Page): Promise<void> {
  await page.evaluate((flag) => {
    window.sessionStorage.setItem(flag, 'armed');
  }, READ_FAILURE_FLAG);
}

// Écritures tentées et lectures en échec depuis le chargement de la page.
export async function storageCounts(page: Page): Promise<{ writes: number; failedReads: number }> {
  return page.evaluate(() => {
    const faults = (window as unknown as FaultyWindow).laboSonoStorageFaults;
    if (faults === undefined) {
      throw new Error('watchStorage doit être appelé avant l’ouverture de la page');
    }
    return { writes: faults.writes, failedReads: faults.failedReads };
  });
}
