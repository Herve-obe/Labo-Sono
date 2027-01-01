// Inspecteur : réglages et état de l'objet sélectionné (appareil, câble ou source).
//
// Les états sont écrits en toutes lettres, les défauts en phrases (celles du moteur), les niveaux
// avec leur unité. Chaque réglage part au moteur ; l'inspecteur montre ce que le moteur a répondu.
import { catalog } from '@labo-sono/content';
import type {
  AcousticSource,
  CableInstance,
  DeviceInstance,
  EquipmentDef,
  ParamDef,
  PortDef,
  PortRef,
  PortState,
  ProjectDocument,
  SignalAtPort,
} from '@labo-sono/engine';
import { EFFORTS, WARNING_CODES } from '@labo-sono/engine';
import { useMemo } from 'react';
import { cableDefOf, equipmentOf, hasCapsule, partsOf, profileOf } from './catalogIndex';
import {
  EFFORT_LABELS,
  formatLength,
  formatLevel,
  formatPlain,
  STATUS_LABELS,
  WARNING_SENTENCES,
} from './format';
import { NumberField } from './NumberField';
import { cableReading, faultsOn, portKey, statesByPort } from './reading';
import { dispatch, removeSelection, usePlateauStore } from './store';
import { FaultMark, PortGlyph, WarningMark } from './symbols';

// HYPOTHÈSE DE L'INTERFACE : distance proposée quand un micro vise une source, 0,10 m (contrat du
// lot L2, partie 7.6), et pas du champ de distance, 0,05 m.
const DEFAULT_AIM_DISTANCE_M = 0.1;
const AIM_DISTANCE_STEP_M = 0.05;

// Nom d'une source acoustique : son profil, suivi de son rang quand plusieurs sources ont le même.
function sourceName(document: ProjectDocument, source: AcousticSource): string {
  const label = profileOf(source.profile)?.label ?? 'Source';
  const alike = document.installation.acousticSources.filter(
    (candidate) => candidate.profile === source.profile,
  );
  return alike.length > 1 ? `${label} (${alike.indexOf(source) + 1})` : label;
}

// Nom de l'origine d'un signal : une source acoustique, ou l'appareil qui produit le signal.
export function originName(document: ProjectDocument, origin: string): string {
  const source = document.installation.acousticSources.find((candidate) => candidate.id === origin);
  if (source !== undefined) {
    return sourceName(document, source);
  }
  const device = document.installation.devices.find((candidate) => candidate.id === origin);
  return (device === undefined ? undefined : equipmentOf(device.def)?.label) ?? 'Origine inconnue';
}

export function originNames(document: ProjectDocument, signals: SignalAtPort[]): string {
  const names = [...new Set(signals.map((signal) => originName(document, signal.origin)))];
  return names.length === 0 ? 'aucune' : names.join(', ');
}

function StatusLine({ state }: { state: PortState | undefined }) {
  const status = state?.status ?? 'absent';
  return (
    <span className="status-line">
      <svg className="status-glyph" viewBox="-8 -8 16 16" aria-hidden="true">
        <PortGlyph status={status} />
      </svg>
      <span className="status-word">{STATUS_LABELS[status]}</span>
    </span>
  );
}

function LevelLine({ state }: { state: PortState | undefined }) {
  if (
    state === undefined ||
    state.unit === null ||
    state.peak === null ||
    state.mean === null ||
    state.signals.length === 0
  ) {
    return null;
  }
  return (
    <span className="level-line mono">
      crête {formatLevel(state.peak, state.unit)}, moyenne {formatLevel(state.mean, state.unit)}
    </span>
  );
}

// Marque et mot d'un port qui porte un défaut ou un avertissement : la même marque que sur le
// plan (contrat du lot L2, partie 9.3, point 22).
function PortFlags({ state }: { state: PortState | undefined }) {
  const hasFault = (state?.faults.length ?? 0) > 0;
  const hasWarning = (state?.warnings.length ?? 0) > 0;
  return (
    <>
      {hasFault ? (
        <span className="port-flag">
          <svg className="flag-glyph" viewBox="-0.5 -10 11 9.5" aria-hidden="true">
            <FaultMark />
          </svg>
          défaut
        </span>
      ) : null}
      {hasWarning ? (
        <span className="port-flag">
          <svg className="flag-glyph" viewBox="0.8 0.8 8 8" aria-hidden="true">
            <WarningMark />
          </svg>
          avertissement
        </span>
      ) : null}
    </>
  );
}

// Défauts et avertissements des ports donnés. Chaque phrase est précédée du libellé du port
// concerné (contrat, partie 9.3, point 22) ; « labels » donne ce libellé pour chaque port.
function Faults({ refs, labels }: { refs: PortRef[]; labels: Map<string, string> }) {
  const state = usePlateauStore((store) => store.state);
  const states = useMemo(() => statesByPort(state), [state]);
  const faults = faultsOn(state, refs);
  // Ports qui portent chaque avertissement, dans l'ordre du moteur.
  const warnings = WARNING_CODES.map((code) => ({
    code,
    ports: refs.filter((ref) => states.get(portKey(ref))?.warnings.includes(code) === true),
  })).filter((warning) => warning.ports.length > 0);
  const names = (ports: PortRef[]): string =>
    ports
      .map((ref) => labels.get(portKey(ref)))
      .filter((label) => label !== undefined)
      .join(', ');
  return (
    <section className="inspector-section">
      <h3>Défauts et avertissements</h3>
      <div data-testid="inspector-faults">
        {faults.length === 0 && warnings.length === 0 ? (
          <p className="quiet">Rien à signaler.</p>
        ) : (
          <ul className="fault-list">
            {faults.map((fault) => (
              <li key={`${fault.code}/${fault.ports.map(portKey).join('+')}`} className="fault">
                <span className="fault-kind">Défaut</span>
                <span className="fault-port">{names(fault.ports)} : </span>
                {fault.message}
              </li>
            ))}
            {warnings.map((warning) => (
              <li key={warning.code} className="warning">
                <span className="fault-kind">Avertissement</span>
                <span className="fault-port">{names(warning.ports)} : </span>
                {WARNING_SENTENCES[warning.code]}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function DeleteButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="button button-danger"
      data-testid="inspector-delete"
      onClick={() => {
        void removeSelection();
      }}
    >
      {label}
    </button>
  );
}

// --- Appareil ------------------------------------------------------------------------------------

function ParamField({ device, param }: { device: DeviceInstance; param: ParamDef }) {
  const id = `inspector-param-${param.id}`;
  const value = device.params[param.id] ?? param.default;
  if (param.kind === 'boolean') {
    return (
      <div className="field-row field-row-check">
        <input
          id={id}
          data-testid={id}
          type="checkbox"
          checked={value === true}
          onChange={(event) => {
            void dispatch({
              type: 'set-param',
              device: device.id,
              param: param.id,
              value: event.target.checked,
            });
          }}
        />
        <label htmlFor={id}>{param.label}</label>
      </div>
    );
  }
  if (param.kind === 'enum') {
    return (
      <div className="field-row">
        <label htmlFor={id}>{param.label}</label>
        <select
          id={id}
          className="field"
          data-testid={id}
          value={String(value)}
          onChange={(event) => {
            void dispatch({
              type: 'set-param',
              device: device.id,
              param: param.id,
              value: event.target.value,
            });
          }}
        >
          {(param.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  // Nombre borné : un curseur. Sans bornes : un champ de saisie.
  const bounded = param.min !== undefined && param.max !== undefined;
  const shown = typeof value === 'number' ? value : Number(param.default);
  const unit = param.unit === undefined ? '' : `\u00a0${param.unit}`;
  return (
    <div className="field-row">
      <label htmlFor={id}>
        {param.label}
        {param.unit === undefined ? '' : ` (${param.unit})`}
      </label>
      <span className="field-with-value">
        <NumberField
          id={id}
          testId={id}
          type={bounded ? 'range' : 'number'}
          value={shown}
          min={param.min}
          max={param.max}
          step={param.step}
          scope={`param:${device.id}:${param.id}`}
          onCommit={(next, mergeKey) =>
            dispatch(
              { type: 'set-param', device: device.id, param: param.id, value: next },
              mergeKey,
            )
          }
        />
        {bounded ? (
          <output className="mono" htmlFor={id}>
            {formatPlain(shown)}
            {unit}
          </output>
        ) : null}
      </span>
    </div>
  );
}

function AimFields({ document, device }: { document: ProjectDocument; device: DeviceInstance }) {
  const placement = document.installation.placements.find(
    (candidate) => candidate.microphone === device.id,
  );
  const sources = document.installation.acousticSources;
  return (
    <section className="inspector-section">
      <h3>Visée</h3>
      <div className="field-row">
        <label htmlFor="inspector-aim-source">Source visée</label>
        <select
          id="inspector-aim-source"
          className="field"
          data-testid="inspector-aim-source"
          value={placement?.source ?? ''}
          onChange={(event) => {
            const source = event.target.value;
            void dispatch(
              source === ''
                ? { type: 'unaim-microphone', microphone: device.id }
                : {
                    type: 'aim-microphone',
                    microphone: device.id,
                    source,
                    distanceM: placement?.distanceM ?? DEFAULT_AIM_DISTANCE_M,
                  },
            );
          }}
        >
          <option value="">Aucune source</option>
          {sources.map((source) => (
            <option key={source.id} value={source.id}>
              {sourceName(document, source)}
            </option>
          ))}
        </select>
      </div>
      {placement === undefined ? (
        <p className="quiet">
          {sources.length === 0
            ? 'Pose une source acoustique sur le plan, puis choisis-la ici.'
            : 'Ce micro ne vise aucune source : il ne capte rien.'}
        </p>
      ) : (
        <div className="field-row">
          <label htmlFor="inspector-aim-distance">Distance à la source (m)</label>
          <NumberField
            id="inspector-aim-distance"
            testId="inspector-aim-distance"
            type="number"
            value={placement.distanceM}
            min={catalog.settings.minDistanceM}
            max={catalog.settings.maxAimDistanceM}
            step={AIM_DISTANCE_STEP_M}
            scope={`aim:${device.id}`}
            onCommit={(next, mergeKey) =>
              dispatch(
                {
                  type: 'aim-microphone',
                  microphone: device.id,
                  source: placement.source,
                  distanceM: next,
                },
                mergeKey,
              )
            }
          />
        </div>
      )}
    </section>
  );
}

function DeviceInspector({
  document,
  device,
  def,
  part,
}: {
  document: ProjectDocument;
  device: DeviceInstance;
  def: EquipmentDef;
  part: string;
}) {
  const state = usePlateauStore((store) => store.state);
  const states = useMemo(() => statesByPort(state), [state]);
  const parts = partsOf(def);
  const partLabel = def.parts === undefined ? null : parts.find((item) => item.id === part)?.label;
  const refs = def.ports.map((port) => ({ device: device.id, port: port.id }));
  // Libellé d'un port dans la liste des ports, repris devant ses défauts et avertissements.
  const portLabel = (port: PortDef): string => {
    const owner = parts.find((item) => item.ports.includes(port.id));
    return def.parts === undefined || owner === undefined
      ? port.label
      : `${owner.label} : ${port.label}`;
  };
  const labels = new Map(
    def.ports.map((port) => [portKey({ device: device.id, port: port.id }), portLabel(port)]),
  );
  return (
    <>
      <h2 data-testid="inspector-title">{def.label}</h2>
      {partLabel === null || partLabel === undefined ? null : (
        <p className="inspector-sub">Partie sélectionnée : {partLabel}</p>
      )}
      {def.params.length === 0 ? null : (
        <section className="inspector-section">
          <h3>Réglages</h3>
          {def.params.map((param) => (
            <ParamField key={param.id} device={device} param={param} />
          ))}
        </section>
      )}
      {hasCapsule(def) ? <AimFields document={document} device={device} /> : null}
      <section className="inspector-section">
        <h3>Ports</h3>
        <ul className="port-list">
          {parts.map((item) =>
            def.ports
              .filter((port) => item.ports.includes(port.id))
              .map((port) => {
                const portState = states.get(portKey({ device: device.id, port: port.id }));
                return (
                  <li
                    key={port.id}
                    data-testid={`inspector-port-${port.id}`}
                    data-faults={(portState?.faults ?? []).join(' ')}
                    data-warnings={(portState?.warnings ?? []).join(' ')}
                  >
                    <span className="port-name">{portLabel(port)}</span>
                    <StatusLine state={portState} />
                    <PortFlags state={portState} />
                    <LevelLine state={portState} />
                    {portState?.phantom === true ? (
                      <span className="quiet">48 V présent</span>
                    ) : null}
                  </li>
                );
              }),
          )}
        </ul>
      </section>
      <Faults refs={refs} labels={labels} />
      <DeleteButton label="Supprimer l'appareil" />
    </>
  );
}

// --- Câble ---------------------------------------------------------------------------------------

function endName(document: ProjectDocument, ref: PortRef): string {
  const device = document.installation.devices.find((candidate) => candidate.id === ref.device);
  const def = device === undefined ? undefined : equipmentOf(device.def);
  const port = def?.ports.find((candidate) => candidate.id === ref.port);
  return def === undefined || port === undefined ? 'port inconnu' : `${port.label} (${def.label})`;
}

function CableInspector({ document, cable }: { document: ProjectDocument; cable: CableInstance }) {
  const state = usePlateauStore((store) => store.state);
  const states = useMemo(() => statesByPort(state), [state]);
  const def = cableDefOf(cable.def);
  const reading = cableReading(cable, states);
  const probe = document.probes.find((candidate) => candidate.cable === cable.id);
  return (
    <>
      <h2 data-testid="inspector-title">{def?.label ?? 'Câble'}</h2>
      <p className="inspector-sub">
        De {endName(document, cable.ends[0])} à {endName(document, cable.ends[1])}
      </p>
      <section className="inspector-section">
        <h3>Réglages</h3>
        <div className="field-row">
          <label htmlFor="inspector-cable-length">Longueur</label>
          <select
            id="inspector-cable-length"
            className="field"
            data-testid="inspector-cable-length"
            value={String(cable.lengthM)}
            onChange={(event) => {
              void dispatch({
                type: 'set-cable-length',
                cable: cable.id,
                lengthM: Number(event.target.value),
              });
            }}
          >
            {(def?.lengthsM ?? [cable.lengthM]).map((lengthM) => (
              <option key={lengthM} value={String(lengthM)}>
                {formatLength(lengthM)}
              </option>
            ))}
          </select>
        </div>
      </section>
      <section className="inspector-section">
        <h3>Signal transporté</h3>
        <p className="signal-line">
          <StatusLine state={reading} />
          <LevelLine state={reading} />
        </p>
        <p className="quiet">Origine : {originNames(document, reading?.signals ?? [])}</p>
      </section>
      <section className="inspector-section">
        <h3>Sonde</h3>
        {probe === undefined ? (
          <button
            type="button"
            className="button"
            data-testid="inspector-add-probe"
            onClick={() => {
              void dispatch({ type: 'add-probe', cable: cable.id });
            }}
          >
            Poser une sonde
          </button>
        ) : (
          <button
            type="button"
            className="button"
            data-testid="inspector-remove-probe"
            onClick={() => {
              void dispatch({ type: 'remove-probe', probe: probe.id });
            }}
          >
            Retirer la sonde
          </button>
        )}
      </section>
      <Faults
        refs={[...cable.ends]}
        labels={new Map(cable.ends.map((end) => [portKey(end), endName(document, end)]))}
      />
      <DeleteButton label="Supprimer le câble" />
    </>
  );
}

// --- Source --------------------------------------------------------------------------------------

function SourceInspector({
  document,
  source,
}: {
  document: ProjectDocument;
  source: AcousticSource;
}) {
  const aimedBy = document.installation.placements.filter(
    (placement) => placement.source === source.id,
  );
  return (
    <>
      <h2 data-testid="inspector-title">{profileOf(source.profile)?.label ?? 'Source'}</h2>
      <p className="inspector-sub">Source acoustique</p>
      <section className="inspector-section">
        <h3>Réglages</h3>
        <div className="field-row">
          <label htmlFor="inspector-effort">Niveau de jeu</label>
          <select
            id="inspector-effort"
            className="field"
            data-testid="inspector-effort"
            value={source.effort}
            onChange={(event) => {
              const effort = EFFORTS.find((candidate) => candidate === event.target.value);
              if (effort !== undefined) {
                void dispatch({ type: 'set-source-effort', source: source.id, effort });
              }
            }}
          >
            {EFFORTS.map((effort) => (
              <option key={effort} value={effort}>
                {EFFORT_LABELS[effort]}
              </option>
            ))}
          </select>
        </div>
      </section>
      <section className="inspector-section">
        <h3>Prise de son</h3>
        {aimedBy.length === 0 ? (
          <p className="quiet">
            Aucun micro ne vise cette source. Sélectionne un micro, puis choisis cette source dans
            son inspecteur.
          </p>
        ) : (
          <ul className="port-list">
            {aimedBy.map((placement) => {
              const device = document.installation.devices.find(
                (candidate) => candidate.id === placement.microphone,
              );
              const label =
                (device === undefined ? undefined : equipmentOf(device.def)?.label) ?? 'Micro';
              return (
                <li key={placement.microphone}>
                  <span className="port-name">{label}</span>
                  <span className="mono">à {formatLength(placement.distanceM)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <DeleteButton label="Supprimer la source" />
    </>
  );
}

// --- Inspecteur ----------------------------------------------------------------------------------

export function Inspector() {
  const document = usePlateauStore((state) => state.document);
  const selection = usePlateauStore((state) => state.selection);

  let kind: 'none' | 'device' | 'cable' | 'source' = 'none';
  let content = (
    <>
      <h2 data-testid="inspector-title">Inspecteur</h2>
      <p className="quiet">
        Sélectionne un appareil, un câble ou une source sur le plan : ses réglages et son état
        s&apos;affichent ici.
      </p>
    </>
  );

  if (document !== null && selection !== null) {
    if (selection.kind === 'device') {
      const device = document.installation.devices.find(
        (candidate) => candidate.id === selection.id,
      );
      const def = device === undefined ? undefined : equipmentOf(device.def);
      if (device !== undefined && def !== undefined) {
        kind = 'device';
        content = (
          <DeviceInspector
            key={device.id}
            document={document}
            device={device}
            def={def}
            part={selection.part}
          />
        );
      }
    } else if (selection.kind === 'cable') {
      const cable = document.installation.cables.find((candidate) => candidate.id === selection.id);
      if (cable !== undefined) {
        kind = 'cable';
        content = <CableInspector key={cable.id} document={document} cable={cable} />;
      }
    } else {
      const source = document.installation.acousticSources.find(
        (candidate) => candidate.id === selection.id,
      );
      if (source !== undefined) {
        kind = 'source';
        content = <SourceInspector key={source.id} document={document} source={source} />;
      }
    }
  }

  return (
    <aside className="inspector" data-testid="inspector" data-kind={kind} aria-label="Inspecteur">
      {content}
    </aside>
  );
}
