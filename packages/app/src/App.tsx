// Coquille de l'application : barre haute, zone de travail, barre d'état.
// Sous 1280 × 720 pixels CSS, un message remplace les vues et la navigation.
import { MinResolutionNotice } from './components/MinResolutionNotice';
import { StatusBar } from './components/StatusBar';
import { TopBar } from './components/TopBar';
import { isLargeEnough, useWindowSize } from './hooks/useWindowSize';
import { ActiveView } from './views/ActiveView';
import './App.css';

export function App() {
  const size = useWindowSize();
  const largeEnough = isLargeEnough(size);

  return (
    <div className="app">
      <TopBar showNavigation={largeEnough} />
      <main className="app-main">
        {largeEnough ? <ActiveView /> : <MinResolutionNotice size={size} />}
      </main>
      <StatusBar />
    </div>
  );
}
