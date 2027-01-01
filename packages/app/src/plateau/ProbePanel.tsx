// Sondes posées sur les câbles : niveau de crête et niveau moyen avec l'unité, état en toutes
// lettres, origine du signal (PRD, section 9). Les lectures viennent du moteur. Le panneau reste
// affiché quelle que soit la sélection.
import { cableDefOf } from './catalogIndex';
import { formatLength, formatLevel, STATUS_LABELS } from './format';
import { originNames } from './Inspector';
import { dispatch, select, usePlateauStore } from './store';
import { PortGlyph } from './symbols';

export function ProbePanel() {
  const document = usePlateauStore((state) => state.document);
  const probes = usePlateauStore((state) => state.probes);

  if (document === null || probes.length === 0) {
    return null;
  }

  return (
    <section className="probe-panel" aria-label="Sondes">
      <h2>Sondes</h2>
      <ul>
        {probes.map((reading, rank) => {
          const cable = document.installation.cables.find(
            (candidate) => candidate.id === reading.cable,
          );
          const label = cable === undefined ? 'Câble' : (cableDefOf(cable.def)?.label ?? 'Câble');
          const hasLevel =
            reading.unit !== null &&
            reading.peak !== null &&
            reading.mean !== null &&
            reading.signals.length > 0;
          const id = `probe-${reading.probe}`;
          return (
            <li key={reading.probe} className="probe" data-testid={id}>
              <div className="probe-head">
                <span className="probe-number" aria-hidden="true">
                  {rank + 1}
                </span>
                <button
                  type="button"
                  className="probe-cable"
                  title="Sélectionner ce câble"
                  onClick={() => {
                    select({ kind: 'cable', id: reading.cable });
                  }}
                >
                  <span className="sr-only">Sonde {rank + 1} : </span>
                  {label}
                  {cable === undefined ? '' : `, ${formatLength(cable.lengthM)}`}
                </button>
                <button
                  type="button"
                  className="button button-small"
                  aria-label={`Retirer la sonde ${rank + 1}`}
                  onClick={() => {
                    void dispatch({ type: 'remove-probe', probe: reading.probe });
                  }}
                >
                  Retirer
                </button>
              </div>
              <dl>
                <div>
                  <dt>Crête</dt>
                  <dd className="mono" data-testid={`${id}-peak`}>
                    {hasLevel && reading.peak !== null && reading.unit !== null
                      ? formatLevel(reading.peak, reading.unit)
                      : 'aucun signal'}
                  </dd>
                </div>
                <div>
                  <dt>Moyenne</dt>
                  <dd className="mono" data-testid={`${id}-mean`}>
                    {hasLevel && reading.mean !== null && reading.unit !== null
                      ? formatLevel(reading.mean, reading.unit)
                      : 'aucun signal'}
                  </dd>
                </div>
                <div>
                  <dt>État</dt>
                  <dd data-testid={`${id}-status`}>
                    <svg className="status-glyph" viewBox="-8 -8 16 16" aria-hidden="true">
                      <PortGlyph status={reading.status} />
                    </svg>
                    {STATUS_LABELS[reading.status]}
                  </dd>
                </div>
                <div>
                  <dt>Origine</dt>
                  <dd data-testid={`${id}-origin`}>{originNames(document, reading.signals)}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
