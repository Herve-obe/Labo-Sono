// Les cinq vues de l'application, dans l'ordre du PRD (section 9).

export const VIEWS = [
  { id: 'plateau', label: 'Plateau' },
  { id: 'console', label: 'Console' },
  { id: 'racks', label: 'Racks' },
  { id: 'exercices', label: 'Exercices et examen' },
  { id: 'memo', label: 'Mémo' },
] as const;

export type ViewId = (typeof VIEWS)[number]['id'];

export const DEFAULT_VIEW: ViewId = 'plateau';
