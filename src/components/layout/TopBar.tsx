import { useState } from 'react';
import { User, Pencil, Check, X } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';

export function TopBar() {
  const { employee, isWorking, refreshEmployee } = useApp();
  const [isEditing, setIsEditing] = useState(false);
  const [newName, setNewName] = useState('');

  const handleEditClick = () => {
    setNewName(employee?.name || '');
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!employee || !newName.trim()) return;

    try {
      const { error } = await supabase
        .from('employees')
        .update({ name: newName.trim() })
        .eq('id', employee.id);

      if (error) throw error;

      toast({ title: "Nombre actualizado" });
      await refreshEmployee();
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating name:', error);
      toast({ title: "Error", description: "No se pudo actualizar el nombre", variant: "destructive" });
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setNewName('');
  };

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
            {isEditing ? (
              <div className="flex items-center gap-2">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="h-7 w-32 text-sm bg-secondary border-border"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSave();
                    if (e.key === 'Escape') handleCancel();
                  }}
                />
                <button
                  onClick={handleSave}
                  className="p-1 hover:bg-primary/20 rounded text-primary"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={handleCancel}
                  className="p-1 hover:bg-destructive/20 rounded text-destructive"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">
                  {employee?.name || 'Cargando...'}
                </p>
                <button
                  onClick={handleEditClick}
                  className="p-1 hover:bg-primary/20 rounded text-muted-foreground hover:text-primary transition-colors"
                  title="Editar nombre"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
            )}
            <p className="text-xs text-muted-foreground capitalize">
              {employee?.role || '---'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
