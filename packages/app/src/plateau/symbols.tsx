// Petits dessins du plan : état d'un port, marques de défaut et d'avertissement, pictogramme d'une
// famille d'équipements, niveau de jeu d'une source.
//
// L'état d'un port se lit à sa forme, pas à sa seule couleur (contrat du lot L2, partie 4.5) :
// anneau vide (absent), anneau barré à mi-hauteur (trop faible), disque plein (correct), losange
// (saturation), anneau barré d'une croix (coupure). Les traits sont dans la couleur du texte : ils
// restent lisibles en niveaux de gris.
import type { Effort, EquipmentFamily, PortStatus } from '@labo-sono/engine';

const RADIUS = 5;

export function PortGlyph({ status }: { status: PortStatus }) {
  switch (status) {
    case 'absent':
      return <circle className="port-ring" r={RADIUS} />;
    case 'low':
      return (
        <>
          <circle className="port-ring" r={RADIUS} />
          <path
            className="port-fill port-fill-low"
            d={`M ${-RADIUS} 0 A ${RADIUS} ${RADIUS} 0 0 0 ${RADIUS} 0 Z`}
          />
          <path className="port-stroke" d={`M ${-RADIUS} 0 H ${RADIUS}`} />
        </>
      );
    case 'ok':
      return <circle className="port-ring port-fill-ok" r={RADIUS} />;
    case 'clipping':
      return (
        <path className="port-ring port-fill-clipping" d="M 0 -6.5 L 6.5 0 L 0 6.5 L -6.5 0 Z" />
      );
    case 'cut':
      return (
        <>
          <circle className="port-ring" r={RADIUS} />
          <path className="port-stroke" d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2" />
        </>
      );
  }
}

// Marque d'un défaut : un triangle plein, en haut à droite du port.
export function FaultMark() {
  return <path className="port-mark port-mark-fault" d="M 5 -9 L 9.5 -1.5 L 0.5 -1.5 Z" />;
}

// Marque d'un avertissement : un petit carré, en bas à droite du port.
export function WarningMark() {
  return <rect className="port-mark port-mark-warning" x={1.8} y={1.8} width={6} height={6} />;
}

// Pictogramme d'une famille d'équipements, dessiné autour de (0 ; 0).
export function FamilyGlyph({ family }: { family: EquipmentFamily }) {
  switch (family) {
    case 'microphone':
      return (
        <g className="glyph">
          <rect x={-4} y={-11} width={8} height={13} rx={4} />
          <path d="M -7 -2 A 7 7 0 0 0 7 -2 M 0 5 V 10 M -4 10 H 4" />
        </g>
      );
    case 'loudspeaker':
    case 'monitoring':
      return (
        <g className="glyph">
          <path d="M -10 -4 H -5 L 1 -10 V 10 L -5 4 H -10 Z" />
          <path d="M 5 -5 A 7 7 0 0 1 5 5 M 8 -8.5 A 12 12 0 0 1 8 8.5" />
        </g>
      );
    case 'console':
    case 'processing':
      return (
        <g className="glyph">
          <path d="M -8 -10 V 10 M 0 -10 V 10 M 8 -10 V 10" />
          <rect className="glyph-solid" x={-11} y={-6} width={6} height={4} />
          <rect className="glyph-solid" x={-3} y={2} width={6} height={4} />
          <rect className="glyph-solid" x={5} y={-3} width={6} height={4} />
        </g>
      );
    case 'transport':
      return (
        <g className="glyph">
          <path d="M -11 0 H -3 L 3 -7 H 11 M -3 0 L 3 7 H 11 M -3 0 H 11" />
        </g>
      );
    case 'source':
    case 'wireless':
    case 'recording':
      return (
        <g className="glyph">
          <path d="M -11 0 Q -8.25 -14 -5.5 0 T 0 0 T 5.5 0 T 11 0" />
        </g>
      );
  }
}

// Niveau de jeu d'une source acoustique : un, deux ou trois arcs.
const EFFORT_ARCS: Record<Effort, number> = { low: 1, medium: 2, high: 3 };

export function SourceGlyph({ effort }: { effort: Effort }) {
  const arcs = EFFORT_ARCS[effort];
  return (
    <g className="glyph">
      <circle className="glyph-solid" cx={-7} cy={0} r={2.6} />
      {[0, 1, 2].slice(0, arcs).map((rank) => {
        const radius = 5 + rank * 4;
        const reach = radius * 0.7;
        return (
          <path
            key={rank}
            d={`M ${-7 + reach} ${-reach} A ${radius} ${radius} 0 0 1 ${-7 + reach} ${reach}`}
          />
        );
      })}
    </g>
  );
}
