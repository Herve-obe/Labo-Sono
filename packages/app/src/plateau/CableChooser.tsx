// Choix du câble entre deux ports : les câbles du catalogue qui les relient, et leurs longueurs.
// Le modèle et la longueur proposés sont déjà retenus : Entrée pose le câble tel quel.
import { useEffect, useRef } from 'react';
import { cableDefOf, equipmentOf } from './catalogIndex';
import { formatLength } from './format';
import {
  chooseCableLength,
  chooseCableOption,
  closeChooser,
  confirmChooser,
  usePlateauStore,
} from './store';

export function CableChooser() {
  const chooser = usePlateauStore((state) => state.chooser);
  const document = usePlateauStore((state) => state.document);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const open = chooser !== null;

  // À l'ouverture, le focus va sur « Poser le câble ». À la fermeture, il revient là où il était
  // (le second port désigné, au clavier).
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const previous = window.document.activeElement;
    confirmRef.current?.focus();
    return () => {
      const lost = window.document.activeElement === window.document.body;
      if (
        lost &&
        (previous instanceof HTMLElement || previous instanceof SVGElement) &&
        previous.isConnected
      ) {
        previous.focus();
      }
    };
  }, [open]);

  if (chooser === null || document === null) {
    return null;
  }

  const endLabel = (ref: { device: string; port: string }): string => {
    const device = document.installation.devices.find((candidate) => candidate.id === ref.device);
    const def = device === undefined ? undefined : equipmentOf(device.def);
    const port = def?.ports.find((candidate) => candidate.id === ref.port);
    return def === undefined || port === undefined ? 'port' : `${port.label} (${def.label})`;
  };

  const option = chooser.options.find((candidate) => candidate.def === chooser.def);

  return (
    <div
      className="cable-chooser"
      data-testid="cable-chooser"
      role="dialog"
      aria-labelledby="cable-chooser-title"
    >
      <h2 id="cable-chooser-title">Quel câble poser ?</h2>
      <p className="quiet">
        De {endLabel(chooser.a)} à {endLabel(chooser.b)}
      </p>
      <div className="chooser-group" role="group" aria-label="Modèle de câble">
        {chooser.options.map((candidate) => {
          const selected = candidate.def === chooser.def;
          return (
            <button
              key={candidate.def}
              type="button"
              className="choice"
              data-testid={`cable-option-${candidate.def}`}
              data-selected={selected ? 'true' : 'false'}
              aria-pressed={selected}
              disabled={candidate.suggestedLengthM === null}
              onClick={() => {
                chooseCableOption(candidate.def);
              }}
            >
              {cableDefOf(candidate.def)?.label ?? 'Câble'}
              {candidate.suggestedLengthM === null ? ' (trop court)' : ''}
            </button>
          );
        })}
      </div>
      <div className="chooser-group" role="group" aria-label="Longueur">
        {(option?.lengths ?? []).map((length) => {
          const selected = length.lengthM === chooser.lengthM;
          return (
            <button
              key={length.lengthM}
              type="button"
              className="choice choice-length mono"
              data-testid={`cable-length-${String(length.lengthM)}`}
              data-selected={selected ? 'true' : 'false'}
              aria-pressed={selected}
              disabled={!length.fits}
              title={length.fits ? undefined : 'Trop court pour la distance à couvrir'}
              onClick={() => {
                chooseCableLength(length.lengthM);
              }}
            >
              {formatLength(length.lengthM)}
              {length.fits ? null : <span className="sr-only">, trop court</span>}
            </button>
          );
        })}
      </div>
      <div className="chooser-actions">
        <button
          ref={confirmRef}
          type="button"
          className="button button-primary"
          data-testid="cable-confirm"
          disabled={chooser.lengthM === null}
          onClick={() => {
            void confirmChooser();
          }}
        >
          Poser le câble
        </button>
        <button type="button" className="button" data-testid="cable-cancel" onClick={closeChooser}>
          Annuler
        </button>
      </div>
    </div>
  );
}
