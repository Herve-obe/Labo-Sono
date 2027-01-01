// Palette : les équipements du catalogue et les sources acoustiques.
// Un clic (ou Entrée) pose l'élément au centre de la vue, en cascade ; glisser-déposer le pose à
// l'endroit lâché (contrat du lot L2, partie 4.3).
import { catalog } from '@labo-sono/content';
import { EQUIPMENT_FAMILIES } from '@labo-sono/engine';
import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { cascadePoint, clientToPlan } from './camera';
import { ACOUSTIC_PROFILES } from './catalogIndex';
import { FAMILY_LABELS } from './format';
import { poseDevice, poseSource } from './store';
import { FamilyGlyph, SourceGlyph } from './symbols';

// Déplacement du pointeur, en pixels, à partir duquel un appui devient un glisser.
const DRAG_THRESHOLD_PX = 4;

type Item =
  { kind: 'device'; id: string; label: string } | { kind: 'source'; id: string; label: string };

interface Ghost {
  label: string;
  x: number;
  y: number;
}

function pose(item: Item, at: { xM: number; yM: number }): void {
  void (item.kind === 'device' ? poseDevice(item.id, at) : poseSource(item.id, at));
}

const GROUPS = EQUIPMENT_FAMILIES.map((family) => ({
  family,
  items: catalog.equipment.filter((def) => def.family === family),
})).filter((group) => group.items.length > 0);

export function Palette() {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // Vrai après un glisser : le clic qui peut le suivre ne pose rien de plus.
  const dragged = useRef(false);

  const onPointerDown = (item: Item, event: PointerEvent<HTMLButtonElement>): void => {
    dragged.current = false;
    if (event.button !== 0) {
      return;
    }
    const start = { x: event.clientX, y: event.clientY };
    const onMove = (move: globalThis.PointerEvent): void => {
      if (
        !dragged.current &&
        Math.hypot(move.clientX - start.x, move.clientY - start.y) < DRAG_THRESHOLD_PX
      ) {
        return;
      }
      dragged.current = true;
      setGhost({ label: item.label, x: move.clientX, y: move.clientY });
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', stop);
      setGhost(null);
    };
    const onUp = (up: globalThis.PointerEvent): void => {
      stop();
      if (!dragged.current) {
        return;
      }
      // Lâché hors du cadre du plan : rien n'est posé.
      const at = clientToPlan(up.clientX, up.clientY);
      if (at !== null) {
        pose(item, at);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', stop);
  };

  const onClick = (item: Item): void => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    const at = cascadePoint();
    if (at !== null) {
      pose(item, at);
    }
  };

  return (
    <nav className="palette" data-testid="palette" aria-label="Palette">
      <h2>Palette</h2>
      <section>
        <h3>Sources acoustiques</h3>
        <ul>
          {ACOUSTIC_PROFILES.map((profile) => {
            const item: Item = { kind: 'source', id: profile.id, label: profile.label };
            return (
              <li key={profile.id}>
                <button
                  type="button"
                  className="palette-item"
                  data-testid={`palette-source-${profile.id}`}
                  onPointerDown={(event) => {
                    onPointerDown(item, event);
                  }}
                  onClick={() => {
                    onClick(item);
                  }}
                >
                  <svg className="palette-glyph" viewBox="-14 -14 28 28" aria-hidden="true">
                    <SourceGlyph effort="medium" />
                  </svg>
                  <span>{profile.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {GROUPS.map((group) => (
        <section key={group.family}>
          <h3>{FAMILY_LABELS[group.family]}</h3>
          <ul>
            {group.items.map((def) => {
              const item: Item = { kind: 'device', id: def.id, label: def.label };
              return (
                <li key={def.id}>
                  <button
                    type="button"
                    className="palette-item"
                    data-testid={`palette-item-${def.id}`}
                    onPointerDown={(event) => {
                      onPointerDown(item, event);
                    }}
                    onClick={() => {
                      onClick(item);
                    }}
                  >
                    <svg className="palette-glyph" viewBox="-14 -14 28 28" aria-hidden="true">
                      <FamilyGlyph family={def.family} />
                    </svg>
                    <span>{def.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {ghost === null ? null : (
        <div className="palette-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          {ghost.label}
        </div>
      )}
    </nav>
  );
}
