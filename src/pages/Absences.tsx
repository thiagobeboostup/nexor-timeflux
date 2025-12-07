import { useState, useEffect } from 'react';
import { Plus, Calendar, Clock, Check, X, AlertCircle } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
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
}

export default function Absences() {
  const { employee, locationId } = useApp();
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    type: 'vacation' as 'vacation' | 'permit' | 'other',
    start_date: '',
    end_date: '',
    reason: ''
  });

  const stats = {
    pending: absences.filter(a => a.status === 'pending').length,
    approved: absences.filter(a => a.status === 'approved').length,
    rejected: absences.filter(a => a.status === 'rejected').length,
  };

  useEffect(() => {
    if (employee) fetchAbsences();
  }, [employee]);

  const fetchAbsences = async () => {
    if (!employee) return;

    const { data, error } = await supabase
      .from('absences')
      .select('*')
      .eq('employee_id', employee.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching absences:', error);
      return;
    }

    setAbsences(data as Absence[]);
  };

  const calculateDays = (start: string, end: string) => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !locationId) return;
    setIsLoading(true);

    try {
      const days = calculateDays(formData.start_date, formData.end_date);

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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-500/20 text-yellow-500';
      case 'approved': return 'bg-primary/20 text-primary';
      case 'rejected': return 'bg-destructive/20 text-destructive';
      default: return 'bg-muted text-muted-foreground';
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
            <button className="cyber-btn flex items-center gap-2">
              <Plus className="w-5 h-5" />
              Nueva Solicitud
            </button>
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
                    onChange={(e) => setFormData(prev => ({ ...prev, start_date: e.target.value }))}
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
                    onChange={(e) => setFormData(prev => ({ ...prev, end_date: e.target.value }))}
                    required
                    className="bg-secondary border-border"
                  />
                </div>
              </div>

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
                <button
                  type="button"
                  onClick={() => setIsDialogOpen(false)}
                  className="cyber-btn-outline"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="cyber-btn disabled:opacity-50"
                >
                  {isLoading ? 'Enviando...' : 'Enviar Solicitud'}
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="cyber-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
            <Clock className="w-6 h-6 text-yellow-500" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Pendientes</p>
            <p className="text-2xl font-display font-bold text-yellow-500">{stats.pending}</p>
          </div>
        </div>

        <div className="cyber-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Check className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Aprobadas</p>
            <p className="text-2xl font-display font-bold neon-text">{stats.approved}</p>
          </div>
        </div>

        <div className="cyber-card flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-destructive/10 flex items-center justify-center border border-destructive/30">
            <X className="w-6 h-6 text-destructive" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Rechazadas</p>
            <p className="text-2xl font-display font-bold text-destructive">{stats.rejected}</p>
          </div>
        </div>
      </div>

      {/* Absences List */}
      <div className="cyber-card">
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
                    <span className={`text-xs font-medium px-2 py-1 rounded flex items-center gap-1 ${getStatusColor(absence.status)}`}>
                      {getStatusIcon(absence.status)}
                      {absence.status === 'pending' ? 'Pendiente' : 
                       absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {new Date(absence.start_date).toLocaleDateString('es-ES')} - {new Date(absence.end_date).toLocaleDateString('es-ES')}
                  </p>
                  {absence.reason && (
                    <p className="text-sm text-muted-foreground mt-2">
                      {absence.reason}
                    </p>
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
      </div>
    </div>
  );
}
