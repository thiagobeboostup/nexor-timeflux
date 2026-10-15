import { useState, useEffect } from 'react';
import { FileText, Download, Clock, Calendar, TrendingUp, Users } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonButton } from '@/components/ui/NeonButton';
import { NeonTable } from '@/components/ui/NeonTable';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDate, formatTime, formatSecondsShort, getStartOfMonth, getEndOfMonth } from '@/lib/dateUtils';

interface SessionReport {
  id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
  title?: string;
  employee_name?: string;
  employee_id: string;
}

interface ReportStats {
  totalHours: number;
  avgDaily: number;
  daysCompleted: number;
  totalSessions: number;
}

interface EmployeeOption {
  id: string;
  name: string;
}

type SessionReportRow = SessionReport & { _kind: 'entry' | 'exit'; _key: string };

const toRows = (list: SessionReport[], newestFirst: boolean): SessionReportRow[] =>
  list.flatMap((s) => {
    const entry = { ...s, _kind: 'entry' as const, _key: `${s.id}-in` };
    if (!s.end_time) return [entry];
    const exit = { ...s, _kind: 'exit' as const, _key: `${s.id}-out` };
    return newestFirst ? [exit, entry] : [entry, exit];
  });

export default function Reports() {
  const { employee, locationId } = useApp();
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
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');

  const isAdmin = employee?.role === 'admin';

  useEffect(() => {
    const start = getStartOfMonth();
    const end = getEndOfMonth();
    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    if (isAdmin && locationId) {
      fetchEmployees();
    }
  }, [isAdmin, locationId]);

  useEffect(() => {
    if (employee && startDate && endDate) {
      fetchReport();
    }
  }, [employee, startDate, endDate, selectedEmployeeId]);

  const fetchEmployees = async () => {
    if (!locationId) return;
    
    const { data, error } = await supabase
      .from('employees')
      .select('id, name')
      .eq('location_id', locationId)
      .order('name');

    if (!error && data) {
      setEmployees(data);
    }
  };

  const fetchReport = async () => {
    if (!employee || !locationId) return;
    setIsLoading(true);

    try {
      let query = supabase
        .from('sessions')
        .select('*')
        .eq('location_id', locationId)
        .eq('status', 'completed')
        .gte('start_time', `${startDate}T00:00:00`)
        .lte('start_time', `${endDate}T23:59:59`)
        .order('start_time', { ascending: false });

      // If admin and "all" selected, fetch all sessions
      // If admin and specific employee selected, filter by that employee
      // If not admin, only fetch own sessions
      if (isAdmin) {
        if (selectedEmployeeId !== 'all') {
          query = query.eq('employee_id', selectedEmployeeId);
        }
      } else {
        query = query.eq('employee_id', employee.id);
      }

      const { data, error } = await query;

      if (error) throw error;

      // If admin, enrich sessions with employee names
      let sessionsData = data as SessionReport[];
      
      if (isAdmin && sessionsData.length > 0) {
        const employeeIds = [...new Set(sessionsData.map(s => s.employee_id))];
        const { data: empData } = await supabase
          .from('employees')
          .select('id, name')
          .in('id', employeeIds);

        if (empData) {
          const empMap = new Map(empData.map(e => [e.id, e.name]));
          sessionsData = sessionsData.map(s => ({
            ...s,
            employee_name: empMap.get(s.employee_id) || 'Desconocido'
          }));
        }
      }

      setSessions(sessionsData);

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

    const headers = isAdmin 
      ? ['Empleado', 'Fecha', 'Hora Entrada', 'Hora Salida', 'Total Horas', 'Título']
      : ['Fecha', 'Hora Entrada', 'Hora Salida', 'Total Horas', 'Título'];
    
    const rows = toRows(sessions, false).map(s => {
      const isExit = s._kind === 'exit';
      const baseRow = [
        new Date(s.start_time).toLocaleDateString('es-ES'),
        isExit ? '---' : new Date(s.start_time).toLocaleTimeString('es-ES'),
        isExit && s.end_time ? new Date(s.end_time).toLocaleTimeString('es-ES') : '---',
        isExit ? (s.total_seconds / 3600).toFixed(2) : '---',
        isExit ? 'Salida' : 'Entrada'
      ];
      
      if (isAdmin) {
        return [s.employee_name || 'Desconocido', ...baseRow];
      }
      return baseRow;
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `reporte_nexor_${startDate}_${endDate}.csv`;
    link.click();

    toast({
      title: "Exportado",
      description: "El reporte ha sido descargado",
    });
  };

  const columns = [
    ...(isAdmin ? [{
      key: 'employee',
      header: 'Empleado',
      render: (session: SessionReportRow) => (
        <span className="font-medium">{session.employee_name || 'Desconocido'}</span>
      )
    }] : []),
    { 
      key: 'date', 
      header: 'Fecha',
      render: (session: SessionReportRow) => (
        <span>
          {new Date(session.start_time).toLocaleDateString('es-ES', {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          })}
        </span>
      )
    },
    { 
      key: 'entry', 
      header: 'Entrada',
      render: (session: SessionReportRow) => session._kind === 'entry' ? formatTime(session.start_time) : '---'
    },
    { 
      key: 'exit', 
      header: 'Salida',
      render: (session: SessionReportRow) => session._kind === 'exit' && session.end_time ? formatTime(session.end_time) : '---'
    },
    { 
      key: 'total', 
      header: 'Total',
      render: (session: SessionReportRow) => (
        <span className="neon-text font-medium">
          {session._kind === 'exit' ? formatSecondsShort(session.total_seconds) : '---'}
        </span>
      )
    },
    { 
      key: 'title', 
      header: 'Título',
      render: (session: SessionReportRow) => (
        <span className="text-muted-foreground text-sm">
          {session._kind === 'exit' ? 'Salida' : 'Entrada'}
        </span>
      )
    }
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            <span className="neon-text">Reportes</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            {isAdmin ? 'Analiza el historial de horas de todos los empleados' : 'Analiza tu historial de horas trabajadas'}
          </p>
        </div>

        <NeonButton onClick={exportToCSV} icon={<Download className="w-5 h-5" />}>
          Exportar CSV
        </NeonButton>
      </div>

      {/* Filters */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Calendar className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Filtros
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {isAdmin && (
            <div className="space-y-2">
              <Label htmlFor="employee_filter">Empleado</Label>
              <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                <SelectTrigger className="bg-secondary border-border">
                  <SelectValue placeholder="Seleccionar empleado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Todos los empleados
                    </div>
                  </SelectItem>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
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
      </NeonCard>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <NeonCard>
          <div className="flex items-center gap-3 mb-3">
            <Clock className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Total horas</span>
          </div>
          <p className="text-3xl font-display font-bold neon-text">{stats.totalHours}h</p>
        </NeonCard>

        <NeonCard>
          <div className="flex items-center gap-3 mb-3">
            <TrendingUp className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Promedio diario</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.avgDaily}h</p>
        </NeonCard>

        <NeonCard>
          <div className="flex items-center gap-3 mb-3">
            <Calendar className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Días trabajados</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.daysCompleted}</p>
        </NeonCard>

        <NeonCard>
          <div className="flex items-center gap-3 mb-3">
            <FileText className="w-5 h-5 text-primary" />
            <span className="text-sm text-muted-foreground">Total sesiones</span>
          </div>
          <p className="text-3xl font-display font-bold text-foreground">{stats.totalSessions}</p>
        </NeonCard>
      </div>

      {/* Sessions Table */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <FileText className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Detalle de Sesiones
          </h2>
        </div>

        {isAdmin ? (
          isLoading ? (
            <p className="text-muted-foreground text-center py-8">Cargando...</p>
          ) : sessions.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No hay sesiones en este período</p>
          ) : (
            <div className="space-y-3">
              {Object.entries(
                sessions.reduce<Record<string, SessionReport[]>>((acc, s) => {
                  const d = new Date(s.start_time);
                  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  (acc[key] ||= []).push(s);
                  return acc;
                }, {})
              )
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([day, daySessions]) => {
                  const sorted = [...daySessions].sort((a, b) =>
                    (a.employee_name || '').localeCompare(b.employee_name || '') ||
                    a.start_time.localeCompare(b.start_time)
                  );
                  const total = daySessions.reduce((acc, s) => acc + (s.total_seconds || 0), 0);
                  const people = new Set(daySessions.map(s => s.employee_id)).size;
                  return (
                    <details key={day} className="group rounded-lg border border-border bg-card">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 hover:bg-secondary rounded-lg">
                        <span className="rounded-md bg-primary/20 px-2.5 py-1 font-bold capitalize text-foreground ring-1 ring-primary/40">
                          {new Date(`${day}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                        </span>
                        <span className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>{people} {people === 1 ? 'empleado' : 'empleados'}</span>
                          <span>{daySessions.length} sesiones</span>
                          <span className="neon-text font-medium">{formatSecondsShort(total)}</span>
                          <span className="transition-transform group-open:rotate-180">▾</span>
                        </span>
                      </summary>
                      <div className="px-4 pb-4 space-y-2">
                        {Object.entries(
                          sorted.reduce<Record<string, SessionReport[]>>((acc, s) => {
                            (acc[s.employee_id] ||= []).push(s);
                            return acc;
                          }, {})
                        ).map(([empId, empSessions]) => {
                          const empTotal = empSessions.reduce((acc, s) => acc + (s.total_seconds || 0), 0);
                          return (
                            <details key={empId} className="group/emp rounded-md border border-border">
                              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-3 py-2 hover:bg-secondary rounded-md">
                                <span className="rounded-md bg-primary/25 px-2.5 py-1 font-bold text-foreground ring-1 ring-primary/50">{empSessions[0].employee_name || 'Desconocido'}</span>
                                <span className="flex items-center gap-4 text-sm text-muted-foreground">
                                  <span>{empSessions.length} sesiones</span>
                                  <span className="neon-text font-medium">{formatSecondsShort(empTotal)}</span>
                                  <span className="transition-transform group-open/emp:rotate-180">▾</span>
                                </span>
                              </summary>
                              <div className="px-3 pb-3">
                                <NeonTable
                                  columns={columns.filter(c => c.key !== 'date' && c.key !== 'employee')}
                                  data={toRows(empSessions, false)}
                                  keyExtractor={(s) => s._key}
                                  emptyMessage=""
                                />
                              </div>
                            </details>
                          );
                        })}
                      </div>
                    </details>
                  );
                })}
            </div>
          )
        ) : (
          <NeonTable
            columns={columns}
            data={toRows(sessions, true)}
            keyExtractor={(s) => s._key}
            emptyMessage="No hay sesiones en este período"
            isLoading={isLoading}
          />
        )}
      </NeonCard>
    </div>
  );
}
