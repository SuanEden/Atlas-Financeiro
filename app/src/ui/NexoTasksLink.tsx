import { ArrowUpRight, ListTodo } from 'lucide-react';

const nexoTasksUrl = 'https://suaneden.github.io/nexo-app/';

const appearances = {
  sidebar: {
    linkClass: 'sidebar-tool-link',
    arrowClass: undefined,
    iconSize: 19,
    arrowSize: 17,
  },
  menu: {
    linkClass: 'more-menu-tool',
    arrowClass: undefined,
    iconSize: 20,
    arrowSize: 20,
  },
  quickAction: {
    linkClass: 'dashboard-mobile-tool',
    arrowClass: 'quick-action-external',
    iconSize: 19,
    arrowSize: 14,
  },
} as const;

export function NexoTasksLink({ placement }: { placement: keyof typeof appearances }) {
  const appearance = appearances[placement];

  return (
    <a className={appearance.linkClass} href={nexoTasksUrl} target="_blank" rel="noopener noreferrer"
      aria-label="Nexo Listas, abre em nova aba">
      <span className={placement==='quickAction'?'quick-action-icon':placement==='menu'?'more-menu-icon':undefined}><ListTodo size={appearance.iconSize} aria-hidden="true" /></span>
      <span className="nexo-link-copy">{placement==='menu'?<><strong>Nexo Listas</strong><small>Organize suas tarefas e projetos</small></>:<>Nexo Listas</>}</span>
      <ArrowUpRight className={appearance.arrowClass} size={appearance.arrowSize} aria-hidden="true" />
    </a>
  );
}
