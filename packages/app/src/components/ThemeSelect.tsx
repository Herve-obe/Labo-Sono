// Choix du thème : automatique, clair ou sombre.
import { useAppStore } from '../store/appStore';
import { isThemeChoice, THEME_CHOICES, THEME_LABELS } from '../theme/theme';

export function ThemeSelect() {
  const theme = useAppStore((state) => state.theme);
  const chooseTheme = useAppStore((state) => state.chooseTheme);

  return (
    <select
      className="theme-select"
      data-testid="theme-select"
      aria-label="Thème de l'interface"
      value={theme}
      onChange={(event) => {
        const choice = event.target.value;
        if (isThemeChoice(choice)) {
          chooseTheme(choice);
        }
      }}
    >
      {THEME_CHOICES.map((choice) => (
        <option key={choice} value={choice}>
          {THEME_LABELS[choice]}
        </option>
      ))}
    </select>
  );
}
