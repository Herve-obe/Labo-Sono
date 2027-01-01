// Point d'entrée de l'interface.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Les feuilles de style communes passent avant tout module qui importe sa propre feuille : à
// poids égal, la règle écrite en dernier l'emporte, et les styles d'une vue doivent pouvoir
// préciser ceux de la base (« .button-primary » après « .button », par exemple).
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { startEngine } from './engine/startEngine';
import { watchOfflineAvailability } from './pwa/offline';

const container = document.getElementById('root');
if (container === null) {
  throw new Error("L'élément #root est absent de index.html.");
}

// Le moteur et le service worker démarrent une seule fois, hors de React.
startEngine();
watchOfflineAvailability();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
