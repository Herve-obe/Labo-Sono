// Message affiché à la place des vues quand la fenêtre est plus petite que 1280 × 720 pixels CSS
// (PRD, section 9).
import { MIN_HEIGHT, MIN_WIDTH } from '../hooks/useWindowSize';
import type { WindowSize } from '../hooks/useWindowSize';
import './MinResolutionNotice.css';

interface MinResolutionNoticeProps {
  size: WindowSize;
}

export function MinResolutionNotice({ size }: MinResolutionNoticeProps) {
  return (
    <section className="min-resolution" data-testid="min-resolution">
      <h1>Fenêtre trop petite</h1>
      <p>
        Labo Sono a besoin d'une fenêtre d'au moins{' '}
        <strong className="mono">
          {MIN_WIDTH} × {MIN_HEIGHT}
        </strong>{' '}
        pixels. La tienne mesure{' '}
        <strong className="mono">
          {size.width} × {size.height}
        </strong>{' '}
        pixels.
      </p>
      <p>
        Agrandis la fenêtre ou passe en plein écran : touche <kbd>F11</kbd> sous Windows et Linux,{' '}
        <span className="keys">
          <kbd>Ctrl</kbd> + <kbd>Cmd</kbd> + <kbd>F</kbd>
        </span>{' '}
        sous macOS. L'application s'ouvrira dès que la fenêtre sera assez grande.
      </p>
    </section>
  );
}
