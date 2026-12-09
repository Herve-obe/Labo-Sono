// Affiche la vue choisie dans la navigation, et elle seule.
import { useAppStore } from '../store/appStore';
import { ConsoleView } from './ConsoleView';
import { ExercisesView } from './ExercisesView';
import { MemoView } from './MemoView';
import { PlateauView } from './PlateauView';
import { RacksView } from './RacksView';

export function ActiveView() {
  const activeView = useAppStore((state) => state.activeView);

  switch (activeView) {
    case 'plateau':
      return <PlateauView />;
    case 'console':
      return <ConsoleView />;
    case 'racks':
      return <RacksView />;
    case 'exercices':
      return <ExercisesView />;
    case 'memo':
      return <MemoView />;
  }
}
