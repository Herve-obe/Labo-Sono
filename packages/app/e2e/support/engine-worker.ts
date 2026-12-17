// Accès au Worker du moteur depuis un parcours : simuler une panne, ou lui poser une question.
//
// Un script installé avant ceux de la page (page.addInitScript) retient chaque Worker à son premier
// envoi de message. L'application n'est pas modifiée ; la technique vaut pour la PWA comme pour la
// version locale ouverte en file://, où le Worker est démarré depuis un Blob.
import type { Page } from '@playwright/test';

interface WatchedWindow {
  laboSonoWorkers?: Worker[];
}

// À appeler avant d'ouvrir la page.
export async function watchEngineWorker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const workers: Worker[] = [];
    (window as unknown as WatchedWindow).laboSonoWorkers = workers;
    const post = Reflect.get(Worker.prototype, 'postMessage') as (...args: unknown[]) => void;
    Worker.prototype.postMessage = function watched(this: Worker, ...args: unknown[]): void {
      if (!workers.includes(this)) {
        workers.push(this);
      }
      Reflect.apply(post, this, args);
    };
  });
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
