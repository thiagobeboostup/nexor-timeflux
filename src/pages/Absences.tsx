import { useState, useEffect } from 'react';
import { Plus, Calendar, Clock, Check, X, AlertCircle } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonButton } from '@/components/ui/NeonButton';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { AbsenceCalendar } from '@/components/AbsenceCalendar';
import { calculateDaysBetween, formatDate } from '@/lib/dateUtils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Absence {
  id: string;
  type: 'vacation' | 'permit' | 'other';
  start_date: string;
  end_date: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  created_at: string;
  employee_id: string;
  employee?: {
    name: string;
    email: string | null;
  };
}

export default function Absences() {
  const { employee, locationId } = useApp();
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [pendingAbsences, setPendingAbsences] = useState<Absence[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    type: 'vacation' as 'vacation' | 'permit' | 'other',
    start_date: '',
    end_date: '',
    reason: ''
  });
  const [dateError, setDateError] = useState('');

  const isAdmin = employee?.role === 'admin';

  const stats = {
    pending: absences.filter(a => a.status === 'pending').length,
    approved: absences.filter(a => a.status === 'approved').length,
    rejected: absences.filter(a => a.status === 'rejected').length,
  };

  useEffect(() => {
    if (employee) fetchAbsences();
  }, [employee]);

  const fetchAbsences = async () => {
    if (!employee || !locationId) return;

    // Fetch user's absences
    const { data: userAbsences } = await supabase
      .from('absences')
      .select('*')
      .eq('employee_id', employee.id)
      .order('created_at', { ascending: false });

    setAbsences((userAbsences as Absence[]) || []);

    // If admin, fetch all location absences with employee info
    if (isAdmin) {
      const { data: locationAbsences } = await supabase
        .from('absences')
        .select(`
          *,
          employee:employees!absences_employee_id_fkey (
            name,
            email
          )
        `)
        .eq('location_id', locationId)
        .neq('employee_id', employee.id)
        .order('created_at', { ascending: false });

      setPendingAbsences((locationAbsences as Absence[]) || []);
    }
  };

  const validateDates = (start: string, end: string) => {
    if (!start || !end) return true;
    
    const startDate = new Date(start);
    const endDate = new Date(end);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (startDate < today) {
      setDateError('La fecha de inicio no puede ser anterior a hoy');
      return false;
    }
    if (endDate < startDate) {
      setDateError('La fecha de fin no puede ser anterior a la de inicio');
      return false;
    }
    setDateError('');
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !locationId) return;
    
    if (!validateDates(formData.start_date, formData.end_date)) return;
    
    setIsLoading(true);

    try {
      const days = calculateDaysBetween(formData.start_date, formData.end_date);

      const { error } = await supabase
        .from('absences')
        .insert({
          employee_id: employee.id,
          location_id: locationId,
          type: formData.type,
          start_date: formData.start_date,
          end_date: formData.end_date,
          days,
          reason: formData.reason || null,
          status: 'pending'
        });

      if (error) throw error;

      toast({
        title: "Solicitud enviada",
        description: "Tu solicitud de ausencia ha sido registrada",
      });

      setIsDialogOpen(false);
      setFormData({ type: 'vacation', start_date: '', end_date: '', reason: '' });
      fetchAbsences();
    } catch (error) {
      console.error('Error creating absence:', error);
      toast({
        title: "Error",
        description: "No se pudo crear la solicitud",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async (absenceId: string) => {
    try {
      const { error } = await supabase
        .from('absences')
        .update({ status: 'approved' })
        .eq('id', absenceId);

      if (error) throw error;

      toast({ title: "Solicitud aprobada" });
      fetchAbsences();
    } catch (error) {
      console.error('Error approving absence:', error);
      toast({ title: "Error", description: "No se pudo aprobar", variant: "destructive" });
    }
  };

  const handleReject = async (absenceId: string) => {
    try {
      const { error } = await supabase
        .from('absences')
        .update({ status: 'rejected' })
        .eq('id', absenceId);

      if (error) throw error;

      toast({ title: "Solicitud rechazada" });
      fetchAbsences();
    } catch (error) {
      console.error('Error rejecting absence:', error);
      toast({ title: "Error", description: "No se pudo rechazar", variant: "destructive" });
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      vacation: 'Vacaciones',
      permit: 'Permiso',
      other: 'Otro'
    };
    return labels[type] || type;
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <Clock className="w-4 h-4" />;
      case 'approved': return <Check className="w-4 h-4" />;
      case 'rejected': return <X className="w-4 h-4" />;
      default: return null;
    }
  };

  const getStatusVariant = (status: string): 'warning' | 'success' | 'danger' => {
    switch (status) {
      case 'pending': return 'warning';
      case 'approved': return 'success';
      case 'rejected': return 'danger';
      default: return 'warning';
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            <span className="neon-text">Ausencias</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Gestiona tus solicitudes de vacaciones y permisos
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <NeonButton icon={<Plus className="w-5 h-5" />}>
              Nueva Solicitud
            </NeonButton>
          </DialogTrigger>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle className="font-display text-xl neon-text">
                Nueva Solicitud de Ausencia
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="type">Tipo de ausencia</Label>
                <Select
                  value={formData.type}
                  onValueChange={(value: 'vacation' | 'permit' | 'other') => 
                    setFormData(prev => ({ ...prev, type: value }))
                  }
                >
                  <SelectTrigger className="bg-secondary border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    <SelectItem value="vacation">Vacaciones</SelectItem>
                    <SelectItem value="permit">Permiso</SelectItem>
                    <SelectItem value="other">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="start_date">Fecha inicio</Label>
                  <Input
                    id="start_date"
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, start_date: e.target.value }));
                      validateDates(e.target.value, formData.end_date);
                    }}
                    required
                    className="bg-secondary border-border"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end_date">Fecha fin</Label>
                  <Input
                    id="end_date"
                    type="date"
                    value={formData.end_date}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, end_date: e.target.value }));
                      validateDates(formData.start_date, e.target.value);
                    }}
                    required
                    className="bg-secondary border-border"
                  />
                </div>
              </div>

              {dateError && (
                <p className="text-destructive text-sm">{dateError}</p>
              )}

              {formData.start_date && formData.end_date && !dateError && (
                <p className="text-sm text-muted-foreground">
                  Total: <span className="neon-text font-bold">{calculateDaysBetween(formData.start_date, formData.end_date)} días</span>
                </p>
              )}

              <div className="space-y-2">
                <Label htmlFor="reason">Motivo</Label>
                <Textarea
                  id="reason"
                  value={formData.reason}
                  onChange={(e) => setFormData(prev => ({ ...prev, reason: e.target.value }))}
                  placeholder="Describe el motivo de tu solicitud..."
                  className="bg-secondary border-border min-h-[100px]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <NeonButton
                  type="button"
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancelar
                </NeonButton>
                <NeonButton type="submit" isLoading={isLoading}>
                  Enviar Solicitud
                </NeonButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
            <Clock className="w-6 h-6 text-yellow-500" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Pendientes</p>
            <p className="text-2xl font-display font-bold text-yellow-500">{stats.pending}</p>
          </div>
        </NeonCard>

        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Check className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Aprobadas</p>
            <p className="text-2xl font-display font-bold neon-text">{stats.approved}</p>
          </div>
        </NeonCard>

        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-destructive/10 flex items-center justify-center border border-destructive/30">
            <X className="w-6 h-6 text-destructive" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Rechazadas</p>
            <p className="text-2xl font-display font-bold text-destructive">{stats.rejected}</p>
          </div>
        </NeonCard>
      </div>

      {/* Calendar View */}
      <AbsenceCalendar />

      {/* Admin: Manage Requests */}
      {isAdmin && pendingAbsences.length > 0 && (
        <NeonCard>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
                <AlertCircle className="w-5 h-5 text-yellow-500" />
              </div>
              <h2 className="text-xl font-display font-bold text-foreground">
                Gestión de Solicitudes
              </h2>
            </div>
            
            {/* Status Filter */}
            <Select
              value={statusFilter}
              onValueChange={(value: 'all' | 'pending' | 'approved' | 'rejected') => setStatusFilter(value)}
            >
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
            {pendingAbsences
              .filter(a => statusFilter === 'all' || a.status === statusFilter)
              .map((absence) => (
              <div
                key={absence.id}
                className={`bg-secondary rounded-lg p-4 border ${
                  absence.status === 'pending' 
                    ? 'border-yellow-500/30' 
                    : absence.status === 'approved'
                    ? 'border-primary/30'
                    : 'border-destructive/30'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-foreground">
                        {absence.employee?.name || 'Empleado'}
                      </span>
                      <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                        {absence.status === 'pending' ? 'Pendiente' : 
                         absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                      </NeonBadge>
                    </div>
                    <p className="text-sm text-primary">
                      {getTypeLabel(absence.type)} - {absence.days} días
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                    </p>
                    {absence.reason && (
                      <p className="text-sm text-muted-foreground italic mt-2">"{absence.reason}"</p>
                    )}
                  </div>
                  {absence.status === 'pending' && (
                    <div className="flex gap-2 flex-wrap justify-end">
                      <NeonButton size="sm" onClick={() => handleApprove(absence.id)}>
                        <Check className="w-4 h-4 mr-1" />
                        Aprobar
                      </NeonButton>
                      <NeonButton size="sm" variant="danger" onClick={() => handleReject(absence.id)}>
                        <X className="w-4 h-4 mr-1" />
                        Rechazar
                      </NeonButton>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {pendingAbsences.filter(a => statusFilter === 'all' || a.status === statusFilter).length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <p>No hay solicitudes {statusFilter !== 'all' ? `${statusFilter === 'pending' ? 'pendientes' : statusFilter === 'approved' ? 'aprobadas' : 'rechazadas'}` : ''}</p>
              </div>
            )}
          </div>
        </NeonCard>
      )}

      {/* User's Absences List */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Calendar className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Historial de Solicitudes
          </h2>
        </div>

        <div className="space-y-4">
          {absences.map((absence) => (
            <div
              key={absence.id}
              className="bg-secondary rounded-lg p-4 border border-border hover:border-primary/30 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-foreground">
                      {getTypeLabel(absence.type)}
                    </span>
                    <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                      {absence.status === 'pending' ? 'Pendiente' : 
                       absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                    </NeonBadge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                  </p>
                  {absence.reason && (
                    <p className="text-sm text-muted-foreground mt-2">{absence.reason}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-2xl font-display font-bold neon-text">{absence.days}</p>
                  <p className="text-xs text-muted-foreground">días</p>
                </div>
              </div>
            </div>
          ))}

          {absences.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No hay solicitudes registradas</p>
            </div>
          )}
        </div>
      </NeonCard>
    </div>
  );
}
