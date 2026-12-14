// Vue vide : son titre et une phrase qui dit dans quel lot elle arrive.
import type { ReactNode } from 'react';
import type { ViewId } from '../views/views';
import './ViewPlaceholder.css';

interface ViewPlaceholderProps {
  id: ViewId;
  title: string;
  children: ReactNode;
  // Boutons proposés sous la phrase d'attente (facultatif).
  actions?: ReactNode;
}

export function ViewPlaceholder({ id, title, children, actions }: ViewPlaceholderProps) {
  return (
    <section className="view" data-testid={`view-${id}`}>
      <h1>{title}</h1>
      <p className="lead">{children}</p>
      {actions === undefined ? null : <div className="view-actions">{actions}</div>}
    </section>
  );
}
