// Choix du câble entre deux ports : les câbles du catalogue qui les relient, et leurs longueurs.
// Le modèle et la longueur proposés sont déjà retenus, et le focus est sur « Poser le câble » :
// Entrée pose le câble tel quel.
//
// C'est un dialogue modal (contrat du lot L2, partie 9.3, point 21) : l'élément « dialog » du
// navigateur, ouvert par showModal. Le reste de la page est alors hors d'atteinte, à la souris
// comme au clavier. Entrée agit sur le bouton qui a le focus, par le navigateur : aucune écoute
// de cette touche n'est posée ici ni ailleurs.
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { cableDefOf, equipmentOf } from './catalogIndex';
import { formatLength } from './format';
import {
  chooseCableLength,
  chooseCableOption,
  closeChooser,
  confirmChooser,
  usePlateauStore,
} from './store';

// Le focus peut-il revenir sur cet élément ?
function canTakeFocus(element: Element | null): element is HTMLElement | SVGElement {
  return (element instanceof HTMLElement || element instanceof SVGElement) && element.isConnected;
}

export function CableChooser() {
  const chooser = usePlateauStore((state) => state.chooser);
  const document = usePlateauStore((state) => state.document);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const open = chooser !== null && document !== null;

  // À l'ouverture, le focus va sur « Poser le câble ». À la fermeture, il revient là où il était
  // (le second port désigné).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || dialog === null) {
      return undefined;
    }
    const previous = window.document.activeElement;
    // Le dialogue s'affiche en haut du plan, centré sur lui : les deux appareils à relier restent
    // le plus souvent visibles dessous.
    const place = (): void => {
      const area = dialog.parentElement?.getBoundingClientRect();
      if (area !== undefined) {
        dialog.style.setProperty('--chooser-top', `${String(area.top + 10)}px`);
        dialog.style.setProperty('--chooser-center', `${String(area.left + area.width / 2)}px`);
        dialog.style.setProperty('--chooser-room', `${String(area.width - 20)}px`);
      }
    };
    place();
    window.addEventListener('resize', place);
    if (!dialog.open) {
      dialog.showModal();
    }
    confirmRef.current?.focus();
    return () => {
      window.removeEventListener('resize', place);
      if (dialog.open) {
        dialog.close();
      }
      if (canTakeFocus(previous)) {
        previous.focus();
      }
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>): void => {
    // Entrée maintenue : le navigateur actionnerait le bouton qui a le focus à chaque répétition
    // de la touche. La répétition est ignorée, un appui fait une action (contrat, partie 9.4,
    // point 34). Le dialogue s'ouvre souvent touche encore enfoncée : sans cela, le câble
    // proposé serait posé sans avoir été lu. Espace n'agit qu'au relâchement : sa répétition ne
    // fait rien d'elle-même.
    if (event.repeat && event.key === 'Enter') {
      event.preventDefault();
      return;
    }
    // Tab et Maj + Tab font le tour des boutons du dialogue, sans en sortir.
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const stops = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const first = stops[0];
    const last = stops.at(-1);
    if (first === undefined || last === undefined) {
      return;
    }
    const active = window.document.activeElement;
    const inside = stops.some((stop) => stop === active);
    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) {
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
    <dialog
      ref={dialogRef}
      className="cable-chooser"
      data-testid="cable-chooser"
      aria-labelledby="cable-chooser-title"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        // Échap : le navigateur demande la fermeture. C'est l'état de la vue qui ferme.
        event.preventDefault();
        closeChooser();
      }}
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
    </dialog>
  );
}
