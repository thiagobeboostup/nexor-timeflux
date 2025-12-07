import { useState, useEffect } from 'react';
import { FileText, Download, Clock, Calendar, TrendingUp } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SessionReport {
  id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
}

interface ReportStats {
  totalHours: number;
  avgDaily: number;
  daysCompleted: number;
  totalSessions: number;
}

export default function Reports() {
  const { employee } = useApp();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sessions, setSessions] = useState<SessionReport[]>([]);
  const [stats, setStats] = useState<ReportStats>({
    totalHours: 0,
    avgDaily: 0,
    daysCompleted: 0,
    totalSessions: 0
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Set default dates to current month
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    setStartDate(firstDay.toISOString().split('T')[0]);
    setEndDate(lastDay.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    if (employee && startDate && endDate) {
      fetchReport();
    }
  }, [employee, startDate, endDate]);

  const fetchReport = async () => {
    if (!employee) return;
    setIsLoading(true);

    try {
      const { data, error } = await supabase
        .from('sessions')
        .select('*')
        .eq('employee_id', employee.id)
        .eq('status', 'completed')
        .gte('start_time', `${startDate}T00:00:00`)
        .lte('start_time', `${endDate}T23:59:59`)
        .order('start_time', { ascending: false });

      if (error) throw error;

      const sessionsData = data as SessionReport[];
      setSessions(sessionsData);

      // Calculate stats
      const totalSeconds = sessionsData.reduce((acc, s) => acc + (s.total_seconds || 0), 0);
      const uniqueDays = new Set(sessionsData.map(s => new Date(s.start_time).toDateString())).size;

      setStats({
        totalHours: Math.round((totalSeconds / 3600) * 100) / 100,
        avgDaily: uniqueDays > 0 ? Math.round((totalSeconds / 3600 / uniqueDays) * 100) / 100 : 0,
        daysCompleted: uniqueDays,
        totalSessions: sessionsData.length
      });
    } catch (error) {
      console.error('Error fetching report:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const exportToCSV = () => {
    if (sessions.length === 0) {
      toast({
        title: "Sin datos",
        description: "No hay sesiones para exportar",
        variant: "destructive"
      });
      return;
    }

    const headers = ['Fecha', 'Hora Entrada', 'Hora Salida', 'Total Horas'];
    const rows = sessions.map(s => [
      new Date(s.start_time).toLocaleDateString('es-ES'),
      new Date(s.start_time).toLocaleTimeString('es-ES'),
      s.end_time ? new Date(s.end_time).toLocaleTimeString('es-ES') : '---',
      (s.total_seconds / 3600).toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `reporte_${startDate}_${endDate}.csv`;
    link.click();

    toast({
      title: "Exportado",
      description: "El reporte ha sido descargado",
    });
  };

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}h ${m}m`;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            <span className="neon-text">Reportes</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Analiza tu historial de horas trabajadas
          </p>
        </div>

        <button onClick={exportToCSV} className="cyber-btn flex items-center gap-2">
          <Download className="w-5 h-5" />
          Exportar CSV
        </button>
      </div>

      {/* Filters */}
      <div className="cyber-card">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Calendar className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Filtros
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="start_date">Fecha inicio</Label>
            <Input
              id="start_date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-secondary border-border"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="end_date">Fecha fin</Label>
            <Input
              id="end_date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-secondary border-border"
            />
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="cyber-card">
          <div className="flex items-center gap-3 mb-3">
            <Clock className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Total horas</span>
          </div>
          <p className="text-3xl font-display font-bold neon-text">{stats.totalHours}h</p>
        </div>

        <div className="cyber-card">
          <div className="flex items-center gap-3 mb-3">
            <TrendingUp className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Promedio diario</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.avgDaily}h</p>
        </div>

        <div className="cyber-card">
          <div className="flex items-center gap-3 mb-3">
            <Calendar className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Días trabajados</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.daysCompleted}</p>
        </div>

        <div className="cyber-card">
          <div className="flex items-center gap-3 mb-3">
            <FileText className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Total sesiones</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.totalSessions}</p>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="cyber-card">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Detalle de Sesiones
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Fecha</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Entrada</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Salida</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Total</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                  <td className="py-3 px-4 text-sm text-foreground">
                    {new Date(session.start_time).toLocaleDateString('es-ES', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric'
                    })}
                  </td>
                  <td className="py-3 px-4 text-sm text-foreground">
                    {new Date(session.start_time).toLocaleTimeString('es-ES', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </td>
                  <td className="py-3 px-4 text-sm text-foreground">
                    {session.end_time 
                      ? new Date(session.end_time).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '---'}
                  </td>
                  <td className="py-3 px-4 text-sm font-medium neon-text">
                    {formatTime(session.total_seconds)}
                  </td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground">
                    {isLoading ? 'Cargando...' : 'No hay sesiones en este período'}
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
