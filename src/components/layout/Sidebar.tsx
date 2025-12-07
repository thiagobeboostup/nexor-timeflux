import { NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Clock, 
  CalendarOff, 
  FileText, 
  Settings,
  Zap
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useApp } from '@/contexts/AppContext';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
  { icon: Clock, label: 'Control Horario', path: '/time-control' },
  { icon: CalendarOff, label: 'Ausencias', path: '/absences' },
  { icon: FileText, label: 'Reportes', path: '/reports' },
  { icon: Settings, label: 'Administración', path: '/admin' },
];

export function Sidebar() {
  const location = useLocation();
  const { employee } = useApp();

  const isAdmin = employee?.role === 'admin';

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-sidebar border-r border-border flex flex-col z-50">
      {/* Logo */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center neon-border">
            <Zap className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold neon-text">NEXOR</h1>
            <p className="text-xs text-muted-foreground">Control Horario</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto scrollbar-cyber">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const isAdminOnly = item.path === '/admin';

          if (isAdminOnly && !isAdmin) return null;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={cn(
                'sidebar-item',
                isActive && 'active'
              )}
            >
              <item.icon className={cn(
                'w-5 h-5 transition-colors',
                isActive ? 'text-primary' : 'text-muted-foreground'
              )} />
              <span className={cn(
                'font-medium transition-colors',
                isActive ? 'text-foreground' : 'text-muted-foreground'
              )}>
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-border">
        <div className="text-xs text-muted-foreground text-center">
          <span className="neon-text">NEXOR</span> v1.0.0
        </div>
      </div>
    </aside>
  );
}
