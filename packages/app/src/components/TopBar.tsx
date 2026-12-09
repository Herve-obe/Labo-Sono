// Barre haute : marque, navigation entre les vues, choix du thème.
// La navigation est retirée quand la fenêtre est trop petite (les vues ne s'ouvrent pas).
import { Brand } from './Brand';
import { ThemeSelect } from './ThemeSelect';
import { ViewNav } from './ViewNav';
import './TopBar.css';

interface TopBarProps {
  showNavigation: boolean;
}

export function TopBar({ showNavigation }: TopBarProps) {
  return (
    <header className="top">
      <Brand />
      {showNavigation ? <ViewNav /> : null}
      <div className="top-spacer" />
      <ThemeSelect />
    </header>
  );
}
