// Choix d'un câble entre deux embases (contrat du lot L2, partie 2.5).
//
// Le moteur propose les câbles du catalogue dont les deux fiches entrent dans les deux embases,
// avec toutes leurs longueurs. Le sens des ports ne compte pas : relier deux sorties est une erreur
// plausible, que le calcul signalera.
import { plugsFit } from './connection';
import type { CableChoice, CableOption, Catalog, PortRef, ProjectDocument } from './domain';
import { cableDistanceM, covers, isRefusal, reject, resolvePort, socketName } from './document';
import type { Refusal, ResolvedPort } from './document';

function refused(refusal: Refusal): CableChoice {
  return { options: [], refusal: { code: refusal.code, message: refusal.message } };
}

function isTaken(document: ProjectDocument, ref: PortRef): boolean {
  return document.installation.cables.some((cable) =>
    cable.ends.some((end) => end.device === ref.device && end.port === ref.port),
  );
}

function portOccupied(end: ResolvedPort, samePort: boolean): CableChoice {
  const where = `le port « ${end.port.label} » de l'appareil « ${end.def.label} »`;
  return refused(
    reject(
      'port-occupied',
      samePort
        ? `Un câble relie deux ports différents : ${where} est désigné deux fois.`
        : `Un câble est déjà branché sur ${where}.`,
    ),
  );
}

// Câbles du catalogue qui relient les ports a et b, dans l'ordre du catalogue. Un câble qui se
// branche dans les deux sens n'apparaît qu'une fois, dans le premier sens qui convient : a puis b.
export function listCables(
  catalog: Catalog,
  document: ProjectDocument,
  a: PortRef,
  b: PortRef,
): CableChoice {
  const first = resolvePort(catalog, document, a);
  if (isRefusal(first)) {
    return refused(first);
  }
  const second = resolvePort(catalog, document, b);
  if (isRefusal(second)) {
    return refused(second);
  }
  if (first.ref.device === second.ref.device && first.ref.port === second.ref.port) {
    return portOccupied(first, true);
  }
  for (const end of [first, second]) {
    if (isTaken(document, end.ref)) {
      return portOccupied(end, false);
    }
  }

  // La distance ne dépend pas du sens du câble.
  const distance = cableDistanceM(catalog, document, [first.ref, second.ref]);
  const options: CableOption[] = [];
  for (const def of catalog.cables) {
    const direct = plugsFit(def, [first.port, second.port]);
    if (!direct && !plugsFit(def, [second.port, first.port])) {
      continue;
    }
    const [from, to] = direct ? [first, second] : [second, first];
    const lengths = def.lengthsM.map((lengthM) => ({
      lengthM,
      fits: distance !== null && covers(lengthM, distance),
    }));
    const fitting = lengths.filter((length) => length.fits).map((length) => length.lengthM);
    options.push({
      def: def.id,
      ends: [
        { device: from.ref.device, port: from.ref.port },
        { device: to.ref.device, port: to.ref.port },
      ],
      lengths,
      suggestedLengthM: fitting.length > 0 ? Math.min(...fitting) : null,
    });
  }
  if (options.length === 0) {
    return refused(
      reject(
        'no-cable-fits',
        `Aucun câble du catalogue ne relie une embase ${socketName(first.port)} à une embase ${socketName(second.port)}.`,
      ),
    );
  }
  return { options, refusal: null };
}
