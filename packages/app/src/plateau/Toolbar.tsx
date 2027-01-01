// Barre d'outils du plateau : annuler, rétablir, exporter, importer, nouveau plateau, zoom.
import { useEffect, useRef, useState } from 'react';
import { fitView, zoomBy, ZOOM_STEP } from './camera';
import { EXPORT_FILE_NAME, exportText } from './storage';
import { importDocumentFile, newDocument, redo, undo, usePlateauStore } from './store';

// HYPOTHÈSE DE L'INTERFACE : durée, en millisecondes, pendant laquelle l'adresse du fichier exporté
// reste valide. Le navigateur doit avoir commencé le téléchargement avant qu'elle soit révoquée ;
// la valeur ne vient ni du PRD ni d'une norme (contrat du lot L2, partie 9.3, point 28).
const EXPORT_URL_LIFETIME_MS = 10_000;

// Télécharge le document tel quel, en JSON indenté (contrat du lot L2, partie 4.6).
function downloadDocument(): void {
  const { document } = usePlateauStore.getState();
  if (document === null) {
    return;
  }
  const url = URL.createObjectURL(new Blob([exportText(document)], { type: 'application/json' }));
  const link = window.document.createElement('a');
  link.href = url;
  link.download = EXPORT_FILE_NAME;
  window.document.body.append(link);
  link.click();
  link.remove();
  // L'adresse est libérée une fois le téléchargement parti.
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, EXPORT_URL_LIFETIME_MS);
}

export function Toolbar() {
  const ready = usePlateauStore((state) => state.document !== null);
  const canUndo = usePlateauStore((state) => state.canUndo);
  const canRedo = usePlateauStore((state) => state.canRedo);
  // Plateau vide : ni appareil, ni câble, ni source. Tout neuf : vide, et son compteur à zéro.
  const isEmpty = usePlateauStore((state) => {
    const installation = state.document?.installation;
    return (
      installation !== undefined &&
      installation.devices.length === 0 &&
      installation.cables.length === 0 &&
      installation.acousticSources.length === 0
    );
  });
  const isPristine = usePlateauStore((state) => state.document?.seq === 0);
  const fileRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  // « Nouveau plateau » demande une confirmation : le premier clic arme le bouton, le second
  // vide le plateau. Pas de boîte de dialogue du navigateur.
  const [armed, setArmed] = useState(false);

  // Armé, le bouton se désarme par Échap ou par un clic ailleurs.
  useEffect(() => {
    if (!armed) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && newRef.current?.contains(event.target) !== true) {
        setArmed(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setArmed(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [armed]);

  return (
    <div
      className="plateau-toolbar"
      data-testid="plateau-toolbar"
      role="toolbar"
      aria-label="Plateau"
    >
      <div className="tool-group">
        <button
          type="button"
          className="button"
          data-testid="undo"
          disabled={!canUndo}
          title="Annuler (Ctrl+Z)"
          onClick={() => {
            void undo();
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          className="button"
          data-testid="redo"
          disabled={!canRedo}
          title="Rétablir (Ctrl+Maj+Z)"
          onClick={() => {
            void redo();
          }}
        >
          Rétablir
        </button>
      </div>
      <div className="tool-group">
        <button
          type="button"
          className="button"
          data-testid="export-document"
          disabled={!ready}
          title="Enregistrer le plateau dans un fichier"
          onClick={downloadDocument}
        >
          Exporter
        </button>
        <button
          type="button"
          className="button"
          data-testid="import-document"
          disabled={!ready}
          title="Ouvrir un plateau enregistré dans un fichier"
          onClick={() => {
            fileRef.current?.click();
          }}
        >
          Importer
        </button>
        <input
          ref={fileRef}
          data-testid="import-file"
          type="file"
          accept=".json,application/json"
          hidden
          tabIndex={-1}
          aria-label="Fichier de plateau à importer"
          onChange={(event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            if (file !== undefined) {
              void importDocumentFile(file);
            }
            // Le même fichier peut être choisi deux fois de suite.
            input.value = '';
          }}
        />
        <button
          ref={newRef}
          type="button"
          className={armed ? 'button button-armed' : 'button'}
          data-testid="new-document"
          disabled={!ready}
          onBlur={() => {
            setArmed(false);
          }}
          onClick={() => {
            if (armed) {
              setArmed(false);
              void newDocument();
            } else if (isEmpty) {
              // Rien à perdre : pas de confirmation. Un plateau tout neuf reste tel quel.
              if (!isPristine) {
                void newDocument();
              }
            } else {
              setArmed(true);
            }
          }}
        >
          {armed ? 'Confirmer : tout effacer ?' : 'Nouveau plateau'}
        </button>
      </div>
      <div className="tool-group">
        <button
          type="button"
          className="button button-square"
          data-testid="zoom-out"
          aria-label="Zoom arrière"
          title="Zoom arrière"
          onClick={() => {
            zoomBy(1 / ZOOM_STEP);
          }}
        >
          {'\u2212'}
        </button>
        <button
          type="button"
          className="button button-square"
          data-testid="zoom-in"
          aria-label="Zoom avant"
          title="Zoom avant"
          onClick={() => {
            zoomBy(ZOOM_STEP);
          }}
        >
          +
        </button>
        <button
          type="button"
          className="button"
          data-testid="zoom-fit"
          title="Cadrer tout le plan"
          onClick={fitView}
        >
          Cadrer
        </button>
      </div>
    </div>
  );
}
