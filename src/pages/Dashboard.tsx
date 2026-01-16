import { useEffect, useState } from 'react';
import { Clock, Calendar, FileCheck, Activity, TrendingUp } from 'lucide-react';
import { NeonClock } from '@/components/ui/NeonClock';
import { NeonCard } from '@/components/ui/NeonCard';
import { StatCard } from '@/components/ui/StatCard';
import { useApp } from '@/contexts/AppContext';
import { useSessionTimer } from '@/hooks/useSessionTimer';
import { supabase } from '@/integrations/supabase/client';
import { getStartOfDay, getStartOfWeek } from '@/lib/dateUtils';

interface WeeklyStats {
  totalHours: number;
  daysWorked: number;
  avgDaily: number;
}

export default function Dashboard() {
  const { employee, isWorking, activeSession, locationId } = useApp();
  const { formatElapsedTime } = useSessionTimer(activeSession?.start_time || null);
  const [hoursToday, setHoursToday] = useState(0);
  const [pendingAbsences, setPendingAbsences] = useState(0);
  const [weeklyStats, setWeeklyStats] = useState<WeeklyStats>({ totalHours: 0, daysWorked: 0, avgDaily: 0 });
  const [usedVacationDays, setUsedVacationDays] = useState(0);

  useEffect(() => {
    if (!employee || !locationId) return;

    const fetchStats = async () => {
      const today = getStartOfDay();
      const weekStart = getStartOfWeek();

      // Single batch query for today's sessions, pending absences, weekly stats, and vacation usage
      const [todayResult, absencesResult, weekResult, vacationResult] = await Promise.all([
        supabase
          .from('sessions')
          .select('total_seconds')
          .eq('employee_id', employee.id)
          .eq('status', 'completed')
          .gte('start_time', today.toISOString()),
        supabase
          .from('absences')
          .select('*', { count: 'exact', head: true })
          .eq('employee_id', employee.id)
          .eq('status', 'pending'),
        supabase
          .from('sessions')
          .select('total_seconds, start_time')
          .eq('employee_id', employee.id)
          .eq('status', 'completed')
          .gte('start_time', weekStart.toISOString()),
        supabase
          .from('absences')
          .select('days')
          .eq('employee_id', employee.id)
          .eq('type', 'vacation')
          .eq('status', 'approved')
          .gte('start_date', `${new Date().getFullYear()}-01-01`)
          .lte('end_date', `${new Date().getFullYear()}-12-31`)
      ]);

      // Today's hours
      const totalSecondsToday = todayResult.data?.reduce((acc, s) => acc + (s.total_seconds || 0), 0) || 0;
      setHoursToday(Math.round((totalSecondsToday / 3600) * 100) / 100);

      // Pending absences
      setPendingAbsences(absencesResult.count || 0);

      // Weekly stats
      if (weekResult.data) {
        const totalSeconds = weekResult.data.reduce((acc, s) => acc + (s.total_seconds || 0), 0);
        const uniqueDays = new Set(weekResult.data.map(s => new Date(s.start_time).toDateString())).size;
        
        setWeeklyStats({
          totalHours: Math.round((totalSeconds / 3600) * 100) / 100,
          daysWorked: uniqueDays,
          avgDaily: uniqueDays > 0 ? Math.round((totalSeconds / 3600 / uniqueDays) * 100) / 100 : 0
        });
      }

      // Vacation usage
      const totalUsedDays = vacationResult.data?.reduce((acc, a) => acc + (a.days || 0), 0) || 0;
      setUsedVacationDays(totalUsedDays);
    };

    fetchStats();
  }, [employee, locationId]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            Bienvenido, <span className="neon-text">{employee?.name || 'Usuario'}</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Aquí tienes un resumen de tu actividad
          </p>
        </div>
      </div>

      {/* Digital Clock */}
      <NeonCard className="text-center py-8">
        <NeonClock size="xl" showDate />
        {isWorking && activeSession && (
          <>
            <div className="mt-6 flex items-center justify-center gap-3">
              <div className="pulse-dot" />
              <span className="text-lg text-primary font-medium">
                Trabajando desde: {new Date(activeSession.start_time).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <p className="text-2xl font-display text-foreground mt-4">
              Tiempo transcurrido: <span className="neon-text">{formatElapsedTime()}</span>
            </p>
          </>
        )}
      </NeonCard>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Horas trabajadas hoy"
          value={`${hoursToday}h`}
          icon={Clock}
          trend={hoursToday >= 8 ? 'up' : 'neutral'}
        />
        <StatCard
          title="Días de vacaciones"
          value={Math.max((employee?.vacation_days || 0) - usedVacationDays, 0)}
          subtitle={`de ${employee?.vacation_days || 0} días (${usedVacationDays} usados)`}
          icon={Calendar}
        />
        <StatCard
          title="Solicitudes pendientes"
          value={pendingAbsences}
          icon={FileCheck}
          trend={pendingAbsences > 0 ? 'neutral' : 'up'}
        />
        <StatCard
          title="Estado actual"
          value={isWorking ? 'Activo' : 'Inactivo'}
          icon={Activity}
        />
      </div>

      {/* Weekly Summary */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <TrendingUp className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Resumen Semanal
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-secondary rounded-lg p-4 border border-border">
            <p className="text-sm text-muted-foreground mb-1">Total horas semana</p>
            <p className="text-2xl font-display font-bold neon-text">{weeklyStats.totalHours}h</p>
          </div>
          <div className="bg-secondary rounded-lg p-4 border border-border">
            <p className="text-sm text-muted-foreground mb-1">Días trabajados</p>
            <p className="text-2xl font-display font-bold text-foreground">{weeklyStats.daysWorked}</p>
          </div>
          <div className="bg-secondary rounded-lg p-4 border border-border">
            <p className="text-sm text-muted-foreground mb-1">Promedio diario</p>
            <p className="text-2xl font-display font-bold text-foreground">{weeklyStats.avgDaily}h</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-6">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-muted-foreground">Progreso semanal (40h)</span>
            <span className="text-primary">{Math.round((weeklyStats.totalHours / 40) * 100)}%</span>
          </div>
          <div className="progress-bar">
            <div 
              className="progress-bar-fill transition-all duration-500"
              style={{ width: `${Math.min((weeklyStats.totalHours / 40) * 100, 100)}%` }}
            />
          </div>
        </div>
      </NeonCard>
    </div>
  );
}
