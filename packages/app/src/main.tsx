// Point d'entrée de l'interface.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startEngine } from './engine/startEngine';
import { watchOfflineAvailability } from './pwa/offline';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';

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
