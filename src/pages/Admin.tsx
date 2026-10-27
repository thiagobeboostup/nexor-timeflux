import { useState, useEffect } from 'react';
import { Users, Settings, Edit2, Save, X, Clock, Check, AlertCircle, Umbrella, Home, Stethoscope, HelpCircle, Calendar, Ban, Eye, Download } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonButton } from '@/components/ui/NeonButton';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/dateUtils';
import { cn } from '@/lib/utils';
import { playNotificationSound } from '@/lib/notificationSound';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useVacationBalances } from '@/hooks/useVacationBalances';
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
interface Absence {
  id: string;
  type: 'vacation' | 'remote' | 'medical' | 'other';
  start_date: string;
  end_date: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  created_at: string;
  employee_id: string;
  start_time: string | null;
  end_time: string | null;
  hours_absent: number | null;
  medical_certificate_url: string | null;
  employee?: {
    name: string;
    email: string | null;
  };
}
export default function Admin() {
  const {
    employee,
    locationId,
    refreshEmployee
  } = useApp();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [settings, setSettings] = useState<LocationSettings | null>(null);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [editingEmployee, setEditingEmployee] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    vacation_days: 0,
    role: 'employee' as 'admin' | 'employee'
  });
  const [isLoading, setIsLoading] = useState(false);
  const [viewingVacationsEmployee, setViewingVacationsEmployee] = useState<Employee | null>(null);
  const [employeeVacations, setEmployeeVacations] = useState<Absence[]>([]);
  const { balances: vacationBalances, year: vacationBalanceYear, refresh: refreshVacationBalances } = useVacationBalances(locationId);

  const fetchUsedVacationDays = async () => {
    if (!locationId || employees.length === 0) return;
    const currentYear = new Date().getFullYear();
    const { data, error } = await supabase
      .from('absences')
      .select('employee_id, days')
      .eq('location_id', locationId)
      .eq('type', 'vacation')
      .eq('status', 'approved')
      .gte('start_date', `${currentYear}-01-01`)
      .lte('start_date', `${currentYear}-12-31`);

    if (error) {
      console.error('Error fetching used vacation days:', error);
      return;
    }

    const usedMap: Record<string, number> = {};
    (data || []).forEach(row => {
      usedMap[row.employee_id] = (usedMap[row.employee_id] || 0) + row.days;
    });
    setEmployeeUsedDays(usedMap);
  };

  useEffect(() => {
    fetchUsedVacationDays();
  }, [employees]);

  useEffect(() => {
    if (locationId) {
      fetchEmployees();
      fetchSettings();
      fetchAbsences();
    }
  }, [locationId]);

  // Real-time subscription for absences
  useEffect(() => {
    if (!locationId) return;
    const channel = supabase.channel('admin-absences-realtime').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'absences',
      filter: `location_id=eq.${locationId}`
    }, payload => {
      console.log('Admin realtime absence update:', payload);
      if (payload.eventType === 'INSERT') {
        playNotificationSound();
        toast({
          title: "Nueva solicitud de ausencia",
          description: "Se ha recibido una nueva solicitud"
        });
      }
      fetchAbsences();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [locationId]);
  const fetchEmployees = async () => {
    if (!locationId) return;
    const {
      data,
      error
    } = await supabase.from('employees').select('*').eq('location_id', locationId).order('name');
    if (error) {
      console.error('Error fetching employees:', error);
      return;
    }
    setEmployees(data as Employee[]);
  };
  const fetchSettings = async () => {
    if (!locationId) return;
    const {
      data,
      error
    } = await supabase.from('settings').select('*').eq('location_id', locationId).maybeSingle();
    if (error) {
      console.error('Error fetching settings:', error);
      return;
    }
    if (data) {
      setSettings(data as LocationSettings);
    } else {
      const defaultSettings: LocationSettings = {
        location_id: locationId,
        workday_limit: 8,
        vacation_days_default: 30
      };
      setSettings(defaultSettings);
    }
  };
  const fetchAbsences = async () => {
    if (!locationId) return;
    const {
      data,
      error
    } = await supabase.from('absences').select(`
        *,
        employee:employees!absences_employee_id_fkey (
          name,
          email
        )
      `).eq('location_id', locationId).order('created_at', {
      ascending: false
    });
    if (error) {
      console.error('Error fetching absences:', error);
      return;
    }
    setAbsences(data as Absence[] || []);
    // Refresh used vacation days when absences change
    fetchUsedVacationDays();
  };

  const handleDownloadCertificate = async (filePath: string) => {
    try {
      // Extract just the path if it's a full URL
      let path = filePath;
      if (filePath.includes('/storage/v1/object/public/medical-certificates/')) {
        path = filePath.split('/storage/v1/object/public/medical-certificates/')[1];
      }
      
      const { data, error } = await supabase.storage
        .from('medical-certificates')
        .createSignedUrl(path, 60); // URL valid for 60 seconds
      
      if (error) throw error;
      
      // Create a temporary link to force download
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.download = path.split('/').pop() || 'justificante';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Error downloading certificate:', error);
      toast({
        title: "Error",
        description: "No se pudo descargar el justificante",
        variant: "destructive"
      });
    }
  };

  const handleApprove = async (absenceId: string) => {
    try {
      const {
        error
      } = await supabase.from('absences').update({
        status: 'approved'
      }).eq('id', absenceId);
      if (error) throw error;
      toast({
        title: "Solicitud aprobada"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error approving absence:', error);
      toast({
        title: "Error",
        description: "No se pudo aprobar",
        variant: "destructive"
      });
    }
  };
  const handleReject = async (absenceId: string) => {
    try {
      const {
        error
      } = await supabase.from('absences').update({
        status: 'rejected'
      }).eq('id', absenceId);
      if (error) throw error;
      toast({
        title: "Solicitud rechazada"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error rejecting absence:', error);
      toast({
        title: "Error",
        description: "No se pudo rechazar",
        variant: "destructive"
      });
    }
  };
  const handleCancelAbsence = async (absenceId: string) => {
    try {
      const {
        error
      } = await supabase.from('absences').delete().eq('id', absenceId);
      if (error) throw error;
      toast({
        title: "Ausencia cancelada",
        description: "La ausencia ha sido cancelada correctamente"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error cancelling absence:', error);
      toast({
        title: "Error",
        description: "No se pudo cancelar la ausencia",
        variant: "destructive"
      });
    }
  };
  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'vacation':
        return <Umbrella className="w-4 h-4" />;
      case 'remote':
        return <Home className="w-4 h-4" />;
      case 'medical':
        return <Stethoscope className="w-4 h-4" />;
      case 'other':
        return <HelpCircle className="w-4 h-4" />;
      default:
        return <Calendar className="w-4 h-4" />;
    }
  };
  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      vacation: 'Vacaciones',
      remote: 'Teletrabajo',
      medical: 'Ausencia médica',
      other: 'Otro'
    };
    return labels[type] || type;
  };
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'vacation':
        return 'text-primary';
      case 'remote':
        return 'text-cyan-400';
      case 'medical':
        return 'text-orange-400';
      case 'other':
        return 'text-purple-400';
      default:
        return 'text-muted-foreground';
    }
  };
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="w-4 h-4" />;
      case 'approved':
        return <Check className="w-4 h-4" />;
      case 'rejected':
        return <X className="w-4 h-4" />;
      default:
        return null;
    }
  };
  const getStatusVariant = (status: string): 'warning' | 'success' | 'danger' => {
    switch (status) {
      case 'pending':
        return 'warning';
      case 'approved':
        return 'success';
      case 'rejected':
        return 'danger';
      default:
        return 'warning';
    }
  };
  const handleEditEmployee = (emp: Employee) => {
    setEditingEmployee(emp.id);
    setEditForm({
      vacation_days: vacationBalances[emp.id]?.total ?? emp.vacation_days,
      role: emp.role
    });
  };

  const handleViewVacations = async (emp: Employee) => {
    setViewingVacationsEmployee(emp);
    const currentYear = new Date().getFullYear();
    const { data, error } = await supabase
      .from('absences')
      .select('*')
      .eq('location_id', locationId || '')
      .eq('employee_id', emp.id)
      .gte('start_date', `${currentYear}-01-01`)
      .lte('start_date', `${currentYear}-12-31`)
      .order('start_date', { ascending: false });
    
    if (error) {
      console.error('Error fetching employee vacations:', error);
      return;
    }
    setEmployeeVacations(data as Absence[] || []);
  };
  const handleSaveEmployee = async (empId: string) => {
    setIsLoading(true);
    try {
      const {
        error
      } = await supabase.from('employees').update({
        vacation_days: editForm.vacation_days,
        role: editForm.role
      }).eq('id', empId).eq('location_id', locationId || '');
      if (error) throw error;
      toast({
        title: "Empleado actualizado",
        description: "Los cambios han sido guardados"
      });
      setEditingEmployee(null);
      fetchEmployees();
      void refreshVacationBalances();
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
        const {
          error
        } = await supabase.from('settings').update({
          workday_limit: settings.workday_limit,
          vacation_days_default: settings.vacation_days_default
        }).eq('id', settings.id);
        if (error) throw error;
      } else {
        const {
          data,
          error
        } = await supabase.from('settings').insert({
          location_id: locationId,
          workday_limit: settings.workday_limit,
          vacation_days_default: settings.vacation_days_default
        }).select().single();
        if (error) throw error;
        setSettings(data as LocationSettings);
      }
      toast({
        title: "Configuración guardada",
        description: "Los ajustes han sido actualizados"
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
    return <div className="flex items-center justify-center min-h-[60vh]">
        <NeonCard className="text-center max-w-md">
          <h2 className="text-2xl font-display font-bold text-foreground mb-2">
            Acceso Restringido
          </h2>
          <p className="text-muted-foreground">
            Solo los administradores pueden acceder a esta sección
          </p>
        </NeonCard>
      </div>;
  }
  return <div className="space-y-8">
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
      <NeonCard>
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
            <Input id="workday_limit" type="number" value={settings?.workday_limit || 8} onChange={e => setSettings(prev => prev ? {
            ...prev,
            workday_limit: parseInt(e.target.value)
          } : null)} className="bg-secondary border-border" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vacation_days_default">Días de vacaciones por defecto</Label>
            <Input id="vacation_days_default" type="number" value={settings?.vacation_days_default || 30} onChange={e => setSettings(prev => prev ? {
            ...prev,
            vacation_days_default: parseInt(e.target.value)
          } : null)} className="bg-secondary border-border" />
          </div>
        </div>

        <div className="mt-6">
          <NeonButton onClick={handleSaveSettings} isLoading={isLoading} icon={<Save className="w-5 h-5" />}>
            Guardar Configuración
          </NeonButton>
        </div>
      </NeonCard>

      {/* Employees List */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Users className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">Empleados</h2>
        </div>

        <div className="overflow-x-auto scrollbar-cyber">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Nombre</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Email</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Rol</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Vacaciones (restantes/total)</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {employees.map(emp => <tr key={emp.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                  <td className="py-3 px-4 text-sm text-foreground font-medium">
                    {emp.name}
                  </td>
                  <td className="py-3 px-4 text-sm text-muted-foreground">
                    {emp.email || '---'}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? <Select value={editForm.role} onValueChange={(value: 'admin' | 'employee') => setEditForm(prev => ({
                  ...prev,
                  role: value
                }))}>
                        <SelectTrigger className="w-32 bg-secondary border-border">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border">
                          <SelectItem value="employee">Empleado</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select> : <NeonBadge variant={emp.role === 'admin' ? 'primary' : 'secondary'}>
                        {emp.role === 'admin' ? 'Admin' : 'Empleado'}
                      </NeonBadge>}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? <Input type="number" value={editForm.vacation_days} onChange={e => setEditForm(prev => ({
                  ...prev,
                  vacation_days: parseInt(e.target.value)
                }))} className="w-20 bg-secondary border-border" /> : (() => {
                      const balance = vacationBalances[emp.id];
                      if (!balance) return <span className="text-muted-foreground">—</span>;
                      const { used, remaining, total, previous_remaining } = balance;
                      return (
                        <div className="text-sm">
                          <span className={cn("font-bold", remaining <= 3 ? "text-destructive" : "neon-text")}>{remaining}</span>
                          <span className="text-muted-foreground"> / {total} días</span>
                          <span className="text-muted-foreground text-xs ml-1">({used} usados)</span>
                          <p className="text-muted-foreground text-xs mt-1">{vacationBalanceYear - 1}: {previous_remaining} no disfrutados</p>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-3 px-4">
                    {editingEmployee === emp.id ? <div className="flex items-center gap-2">
                        <button onClick={() => handleSaveEmployee(emp.id)} disabled={isLoading} className="p-2 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 transition-colors">
                          <Save className="w-4 h-4" />
                        </button>
                        <button onClick={() => setEditingEmployee(null)} className="p-2 rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      </div> : <div className="flex items-center gap-2">
                        <button onClick={() => handleViewVacations(emp)} className="p-2 rounded-lg bg-secondary hover:bg-cyan-500/20 text-muted-foreground hover:text-cyan-400 transition-colors" title="Ver vacaciones tomadas">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleEditEmployee(emp)} className="p-2 rounded-lg bg-secondary hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors" title="Editar empleado">
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </div>}
                  </td>
                </tr>)}
              {employees.length === 0 && <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No hay empleados registrados
                  </td>
                </tr>}
            </tbody>
          </table>
        </div>
      </NeonCard>

      {/* Absence Requests Management */}
      <NeonCard>
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
              <AlertCircle className="w-5 h-5 text-yellow-500" />
            </div>
            <h2 className="text-xl font-display font-bold text-foreground">
              Gestión de Solicitudes de Ausencia
            </h2>
          </div>
          
          {/* Status Filter */}
          <Select value={statusFilter} onValueChange={(value: 'all' | 'pending' | 'approved' | 'rejected') => setStatusFilter(value)}>
            <SelectTrigger className="w-[180px] bg-secondary border-border">
              <SelectValue placeholder="Filtrar por estado" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="pending">Pendientes</SelectItem>
              <SelectItem value="approved">Aprobadas</SelectItem>
              <SelectItem value="rejected">Rechazadas</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-4">
          {absences.filter(a => statusFilter === 'all' || a.status === statusFilter).map(absence => <div key={absence.id} className={cn("bg-secondary rounded-lg p-4 border", absence.status === 'pending' ? 'border-yellow-500/30' : absence.status === 'approved' ? 'border-primary/30' : 'border-destructive/30')}>
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className={cn("", getTypeColor(absence.type))}>
                      {getTypeIcon(absence.type)}
                    </span>
                    <span className="font-medium text-foreground">
                      {absence.employee?.name || 'Empleado'}
                    </span>
                    <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                      {absence.status === 'pending' ? 'Pendiente' : absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                    </NeonBadge>
                  </div>
                  <p className={cn("text-sm", getTypeColor(absence.type))}>
                    {getTypeLabel(absence.type)} - {absence.days} días
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                  </p>
                  {absence.type === 'medical' && absence.start_time && <p className="text-sm text-orange-400">
                      Horario: {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
                    </p>}
                  {absence.type === 'medical' && (
                    <div className="flex items-center gap-2 mt-1">
                      {absence.medical_certificate_url ? (
                        <button 
                          onClick={() => handleDownloadCertificate(absence.medical_certificate_url!)}
                          className="flex items-center gap-1 text-sm text-primary hover:underline cursor-pointer bg-transparent border-none"
                        >
                          <Download className="w-4 h-4" />
                          Descargar justificante
                        </button>
                      ) : (
                        <span className="text-sm text-orange-400/70 flex items-center gap-1">
                          <AlertCircle className="w-4 h-4" />
                          Sin justificante
                        </span>
                      )}
                    </div>
                  )}
                  {absence.reason && <p className="text-sm text-muted-foreground italic mt-2">"{absence.reason}"</p>}
                </div>
                {absence.status === 'pending' && <div className="flex gap-2 flex-wrap justify-end">
                    <NeonButton size="sm" onClick={() => handleApprove(absence.id)}>
                      <Check className="w-4 h-4 mr-1" />
                      Aprobar
                    </NeonButton>
                    <NeonButton size="sm" variant="danger" onClick={() => handleReject(absence.id)}>
                      <X className="w-4 h-4 mr-1" />
                      Rechazar
                    </NeonButton>
                  </div>}
                {absence.status === 'approved' && <div className="flex gap-2 flex-wrap justify-end">
                    <NeonButton size="sm" variant="outline" onClick={() => handleCancelAbsence(absence.id)}>
                      <Ban className="w-4 h-4 mr-1" />
                      Cancelar
                    </NeonButton>
                  </div>}
              </div>
            </div>)}

          {absences.filter(a => statusFilter === 'all' || a.status === statusFilter).length === 0 && <div className="text-center py-8 text-muted-foreground">
              <p>No hay solicitudes {statusFilter !== 'all' ? `${statusFilter === 'pending' ? 'pendientes' : statusFilter === 'approved' ? 'aprobadas' : 'rechazadas'}` : ''}</p>
            </div>}
        </div>
      </NeonCard>

      {/* Absence Details Modal */}
      <Dialog open={!!viewingVacationsEmployee} onOpenChange={(open) => !open && setViewingVacationsEmployee(null)}>
        <DialogContent className="bg-card border-border max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              Incidencias de {viewingVacationsEmployee?.name} ({new Date().getFullYear()})
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {employeeVacations.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Este empleado no tiene incidencias este año
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-3 text-sm text-muted-foreground mb-4">
                  {(() => {
                    const byType: Record<string, number> = {};
                    employeeVacations.forEach(a => {
                      byType[a.type] = (byType[a.type] || 0) + (a.type === 'medical' ? (a.hours_absent || 0) : a.days);
                    });
                    const typeLabels: Record<string, string> = { vacation: 'Vacaciones', remote: 'Teletrabajo', medical: 'Médico', other: 'Otros' };
                    return Object.entries(byType).map(([type, count]) => (
                      <span key={type}>
                        {typeLabels[type] || type}: <span className="text-primary font-medium">{type === 'medical' ? `${count}h` : `${count} días`}</span>
                      </span>
                    ));
                  })()}
                </div>
                {employeeVacations.map(absence => {
                  const typeConfig: Record<string, { icon: typeof Umbrella; label: string; color: string }> = {
                    vacation: { icon: Umbrella, label: 'Vacaciones', color: 'text-primary' },
                    remote: { icon: Home, label: 'Teletrabajo', color: 'text-blue-400' },
                    medical: { icon: Stethoscope, label: 'Médico', color: 'text-red-400' },
                    other: { icon: HelpCircle, label: 'Otro', color: 'text-yellow-400' },
                  };
                  const config = typeConfig[absence.type] || typeConfig.other;
                  const Icon = config.icon;
                  const statusLabels: Record<string, string> = { pending: 'Pendiente', approved: 'Aprobada', rejected: 'Rechazada' };
                  const statusColors: Record<string, string> = { pending: 'text-yellow-400', approved: 'text-primary', rejected: 'text-destructive' };
                  return (
                    <div key={absence.id} className="bg-secondary rounded-lg p-4 border border-border">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                          <Icon className={cn("w-4 h-4", config.color)} />
                          <span className="font-medium text-foreground">{config.label}</span>
                          {absence.type === 'medical' ? (
                            <span className="text-sm text-muted-foreground">{absence.hours_absent || 0}h</span>
                          ) : (
                            <span className="text-sm text-muted-foreground">{absence.days} días</span>
                          )}
                        </div>
                        <span className={cn("text-xs font-medium", statusColors[absence.status])}>
                          {statusLabels[absence.status]}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(absence.start_date)}{absence.start_date !== absence.end_date ? ` - ${formatDate(absence.end_date)}` : ''}
                      </p>
                      {absence.type === 'medical' && absence.start_time && absence.end_time && (
                        <p className="text-sm text-muted-foreground">{absence.start_time} - {absence.end_time}</p>
                      )}
                      {absence.reason && (
                        <p className="text-sm text-muted-foreground italic mt-2">"{absence.reason}"</p>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>;
}