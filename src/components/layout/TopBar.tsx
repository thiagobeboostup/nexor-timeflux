import { User } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';

export function TopBar() {
  const { employee, isWorking, activeSession } = useApp();

  return (
    <header className="h-16 bg-card border-b border-border flex items-center justify-between px-6">
      <div className="flex items-center gap-4">
        <h2 className="font-display text-lg text-foreground">
          Panel de Control
        </h2>
      </div>

      <div className="flex items-center gap-6">
        {/* Status Indicator */}
        <div className="flex items-center gap-3 px-4 py-2 rounded-lg bg-secondary">
          {isWorking ? (
            <>
              <div className="pulse-dot" />
              <span className="text-sm font-medium text-primary">Trabajando</span>
            </>
          ) : (
            <>
              <div className="w-3 h-3 rounded-full bg-muted-foreground/50" />
              <span className="text-sm font-medium text-muted-foreground">Inactivo</span>
            </>
          )}
        </div>

        {/* User Info */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center border border-primary/30">
            <User className="w-5 h-5 text-primary" />
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-foreground">
              {employee?.name || 'Cargando...'}
            </p>
            <p className="text-xs text-muted-foreground capitalize">
              {employee?.role || '---'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
