// Accès au Worker du moteur depuis un parcours : simuler une panne, ou lui poser une question.
//
// Un script installé avant ceux de la page (page.addInitScript) retient chaque Worker à son premier
// envoi de message. L'application n'est pas modifiée ; la technique vaut pour la PWA comme pour la
// version locale ouverte en file://, où le Worker est démarré depuis un Blob.
import type { Page } from '@playwright/test';

// Ce que le parcours fait des messages que la page envoie au Worker :
// - « pass » : ils passent (défaut) ;
// - « mute » : ils sont comptés mais n'arrivent pas, le Worker ne répond donc jamais ;
// - « hold » : ils sont retenus, puis remis dans l'ordre par releaseEngineWorker.
export type WorkerMode = 'pass' | 'mute' | 'hold';

interface WatchedWindow {
  laboSonoWorkers?: Worker[];
  laboSonoMode?: WorkerMode;
  // Messages envoyés par la page, dans l'ordre, quel que soit le mode.
  laboSonoSent?: unknown[];
  laboSonoHeld?: { worker: Worker; args: unknown[] }[];
  laboSonoRelease?: () => number;
  // Nombre d'appels à Worker.terminate().
  laboSonoTerminated?: number;
}

// À appeler avant d'ouvrir la page. « mode » vaut dès le premier message de la page.
export async function watchEngineWorker(page: Page, mode: WorkerMode = 'pass'): Promise<void> {
  await page.addInitScript((initialMode) => {
    const watched = window as unknown as WatchedWindow;
    const workers: Worker[] = [];
    const sent: unknown[] = [];
    const held: { worker: Worker; args: unknown[] }[] = [];
    watched.laboSonoWorkers = workers;
    watched.laboSonoMode = initialMode;
    watched.laboSonoSent = sent;
    watched.laboSonoHeld = held;
    watched.laboSonoTerminated = 0;
    const post = Reflect.get(Worker.prototype, 'postMessage') as (...args: unknown[]) => void;
    Worker.prototype.postMessage = function watchedPost(this: Worker, ...args: unknown[]): void {
      if (!workers.includes(this)) {
        workers.push(this);
      }
      sent.push(args[0]);
      if (watched.laboSonoMode === 'mute') {
        return;
      }
      if (watched.laboSonoMode === 'hold') {
        held.push({ worker: this, args });
        return;
      }
      Reflect.apply(post, this, args);
    };
    watched.laboSonoRelease = (): number => {
      const released = held.splice(0, held.length);
      for (const message of released) {
        Reflect.apply(post, message.worker, message.args);
      }
      return released.length;
    };
    const terminate = Reflect.get(Worker.prototype, 'terminate') as () => void;
    Worker.prototype.terminate = function watchedTerminate(this: Worker): void {
      watched.laboSonoTerminated = (watched.laboSonoTerminated ?? 0) + 1;
      Reflect.apply(terminate, this, []);
    };
  }, mode);
}

// Change le sort des messages que la page envoie au Worker, à partir de maintenant.
export async function setEngineWorkerMode(page: Page, mode: WorkerMode): Promise<void> {
  await page.evaluate((next) => {
    (window as unknown as WatchedWindow).laboSonoMode = next;
  }, mode);
}

// Remet au Worker, dans l'ordre, les messages retenus, et repasse en mode « pass ». Rend leur
// nombre.
export async function releaseEngineWorker(page: Page): Promise<number> {
  return page.evaluate(() => {
    const watched = window as unknown as WatchedWindow;
    watched.laboSonoMode = 'pass';
    return watched.laboSonoRelease?.() ?? 0;
  });
}

// Messages envoyés par la page au Worker depuis l'ouverture, dans l'ordre.
export async function sentToEngineWorker(
  page: Page,
): Promise<({ id?: number; type?: string } & Record<string, unknown>)[]> {
  return page.evaluate(
    () =>
      ((window as unknown as WatchedWindow).laboSonoSent ?? []) as ({
        id?: number;
        type?: string;
      } & Record<string, unknown>)[],
  );
}

// Nombre d'arrêts du Worker demandés par la page (Worker.terminate()).
export async function terminatedWorkerCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as WatchedWindow).laboSonoTerminated ?? 0);
}

export async function watchedWorkerCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as WatchedWindow).laboSonoWorkers?.length ?? 0);
}

// Simule une exception non rattrapée dans le Worker : le navigateur la signale à la page par un
// événement « error » sur l'objet Worker. Rend le nombre de Workers touchés.
export async function crashEngineWorker(page: Page): Promise<number> {
  return page.evaluate(() => {
    const workers = (window as unknown as WatchedWindow).laboSonoWorkers ?? [];
    for (const worker of workers) {
      worker.dispatchEvent(new ErrorEvent('error', { message: 'Panne simulée par le parcours.' }));
    }
    return workers.length;
  });
}

// Envoie au Worker une requête que l'application n'envoie pas, suivie d'un « ping ». Le Worker
// traite ses messages dans l'ordre : quand le « pong » arrive, la réponse à la requête est déjà
// passée, s'il y en a une. Rend le type de cette réponse, ou null si le Worker n'a rien répondu.
export async function askEngineWorker(
  page: Page,
  request: { id: number; type: string } & Record<string, unknown>,
): Promise<string | null> {
  return page.evaluate(
    (message) =>
      new Promise<string | null>((resolve, reject) => {
        const worker = (window as unknown as WatchedWindow).laboSonoWorkers?.[0];
        if (worker === undefined) {
          reject(new Error('aucun Worker du moteur retenu'));
          return;
        }
        const pingId = message.id + 1;
        let answer: string | null = null;
        const listener = (event: MessageEvent<unknown>): void => {
          const data = event.data;
          if (typeof data !== 'object' || data === null) {
            return;
          }
          const id: unknown = Reflect.get(data, 'id');
          if (id === message.id) {
            answer = String(Reflect.get(data, 'type'));
          }
          if (id === pingId) {
            worker.removeEventListener('message', listener);
            resolve(answer);
          }
        };
        worker.addEventListener('message', listener);
        worker.postMessage(message);
        worker.postMessage({ id: pingId, type: 'ping' });
      }),
    request,
  );
}

// Fait arriver à la page, comme venant du Worker, une suite de messages donnés tels quels : réponse
// vide, illisible ou d'identifiant inconnu. Rend le nombre de Workers touchés.
export async function deliverFromEngineWorker(page: Page, messages: unknown[]): Promise<number> {
  return page.evaluate((list) => {
    const workers = (window as unknown as WatchedWindow).laboSonoWorkers ?? [];
    for (const worker of workers) {
      for (const data of list) {
        worker.dispatchEvent(new MessageEvent('message', { data }));
      }
    }
    return workers.length;
  }, messages);
}
