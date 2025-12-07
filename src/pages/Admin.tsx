import { useState, useEffect } from 'react';
import { Users, Settings, Edit2, Save, X } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Employee {
  id: string;
  name: string;
  email: string | null;
  role: 'admin' | 'employee';
  vacation_days: number;
}

interface LocationSettings {
  id?: string;
  location_id: string;
  workday_limit: number;
  vacation_days_default: number;
}

export default function Admin() {
  const { employee, locationId, refreshEmployee } = useApp();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [settings, setSettings] = useState<LocationSettings | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ vacation_days: 0, role: 'employee' as 'admin' | 'employee' });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (locationId) {
      fetchEmployees();
      fetchSettings();
    }
  }, [locationId]);

  const fetchEmployees = async () => {
    if (!locationId) return;

    const { data, error } = await supabase
      .from('employees')
      .select('*')
      .eq('location_id', locationId)
      .order('name');

    if (error) {
      console.error('Error fetching employees:', error);
      return;
    }

    setEmployees(data as Employee[]);
  };

  const fetchSettings = async () => {
    if (!locationId) return;

    const { data, error } = await supabase
      .from('settings')
      .select('*')
      .eq('location_id', locationId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching settings:', error);
      return;
    }

    if (data) {
      setSettings(data as LocationSettings);
    } else {
      // Create default settings
      const defaultSettings: LocationSettings = {
        location_id: locationId,
        workday_limit: 8,
        vacation_days_default: 30
      };
      setSettings(defaultSettings);
    }
  };

  const handleEditEmployee = (emp: Employee) => {
    setEditingEmployee(emp.id);
    setEditForm({ vacation_days: emp.vacation_days, role: emp.role });
  };

  const handleSaveEmployee = async (empId: string) => {
    setIsLoading(true);

    try {
      const { error } = await supabase
        .from('employees')
        .update({
          vacation_days: editForm.vacation_days,
          role: editForm.role
        })
        .eq('id', empId);

      if (error) throw error;

      toast({
        title: "Empleado actualizado",
        description: "Los cambios han sido guardados",
      });

      setEditingEmployee(null);
      fetchEmployees();
      
      // Refresh current employee if editing self
      if (empId === employee?.id) {
        refreshEmployee();
      }
    } catch (error) {
      console.error('Error updating employee:', error);
      toast({
        title: "Error",
        description: "No se pudo actualizar el empleado",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settings || !locationId) return;
    setIsLoading(true);

    try {
      if (settings.id) {
        const { error } = await supabase
          .from('settings')
          .update({
            workday_limit: settings.workday_limit,
            vacation_days_default: settings.vacation_days_default
          })
          .eq('id', settings.id);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('settings')
          .insert({
            location_id: locationId,
            workday_limit: settings.workday_limit,
            vacation_days_default: settings.vacation_days_default
          })
          .select()
          .single();

        if (error) throw error;
        setSettings(data as LocationSettings);
      }

      toast({
        title: "Configuración guardada",
        description: "Los ajustes han sido actualizados",
      });
    } catch (error) {
      console.error('Error saving settings:', error);
      toast({
        title: "Error",
        description: "No se pudo guardar la configuración",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (employee?.role !== 'admin') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <h2 className="text-2xl font-display font-bold text-foreground mb-2">
            Acceso Restringido
          </h2>
          <p className="text-muted-foreground">
            Solo los administradores pueden acceder a esta sección
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">
          <span className="neon-text">Administración</span>
        </h1>
        <p className="text-muted-foreground mt-1">
          Gestiona empleados y configuración de la empresa
        </p>
      </div>

      {/* Company Settings */}
      <div className="cyber-card">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Settings className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Ajustes de Empresa
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label htmlFor="workday_limit">Límite diario de horas</Label>
            <Input
              id="workday_limit"
              type="number"
              value={settings?.workday_limit || 8}
              onChange={(e) => setSettings(prev => prev ? { ...prev, workday_limit: parseInt(e.target.value) } : null)}
              className="bg-secondary border-border"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vacation_days_default">Días de vacaciones por defecto</Label>
            <Input
              id="vacation_days_default"
              type="number"
              value={settings?.vacation_days_default || 30}
              onChange={(e) => setSettings(prev => prev ? { ...prev, vacation_days_default: parseInt(e.target.value) } : null)}
              className="bg-secondary border-border"
            />
          </div>
        </div>

        <div className="mt-6">
          <button
            onClick={handleSaveSettings}
            disabled={isLoading}
            className="cyber-btn flex items-center gap-2"
          >
            <Save className="w-5 h-5" />
            Guardar Configuración
          </button>
        </div>
      </div>

      {/* Employees List */}
      <div className="cyber-card">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Users className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Empleados del Tenant
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Nombre</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Email</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Rol</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Vacaciones</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                  <td className="py-3 px-4 text-sm text-foreground font-medium">
                    {emp.name}
                  </td>
                  <td className="py-3 px-4 text-sm text-muted-foreground">
                    {emp.email || '---'}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? (
                      <Select
                        value={editForm.role}
                        onValueChange={(value: 'admin' | 'employee') => 
                          setEditForm(prev => ({ ...prev, role: value }))
                        }
                      >
                        <SelectTrigger className="w-32 bg-secondary border-border">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border">
                          <SelectItem value="employee">Empleado</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className={`text-xs font-medium px-2 py-1 rounded ${
                        emp.role === 'admin' 
                          ? 'bg-primary/20 text-primary' 
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        {emp.role === 'admin' ? 'Admin' : 'Empleado'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? (
                      <Input
                        type="number"
                        value={editForm.vacation_days}
                        onChange={(e) => setEditForm(prev => ({ ...prev, vacation_days: parseInt(e.target.value) }))}
                        className="w-20 bg-secondary border-border"
                      />
                    ) : (
                      <span className="text-sm neon-text font-medium">{emp.vacation_days} días</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleSaveEmployee(emp.id)}
                          disabled={isLoading}
                          className="p-2 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 transition-colors"
                        >
                          <Save className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingEmployee(null)}
                          className="p-2 rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEditEmployee(emp)}
                        className="p-2 rounded-lg bg-secondary hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No hay empleados registrados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
