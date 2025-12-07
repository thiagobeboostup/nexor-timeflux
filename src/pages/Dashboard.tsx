import { useEffect, useState } from 'react';
import { Clock, Calendar, FileCheck, Activity, TrendingUp, Zap } from 'lucide-react';
import { DigitalClock } from '@/components/ui/DigitalClock';
import { StatCard } from '@/components/ui/StatCard';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';

interface WeeklyStats {
  totalHours: number;
  daysWorked: number;
  avgDaily: number;
}

export default function Dashboard() {
  const { employee, isWorking, activeSession, locationId } = useApp();
  const [hoursToday, setHoursToday] = useState(0);
  const [pendingAbsences, setPendingAbsences] = useState(0);
  const [weeklyStats, setWeeklyStats] = useState<WeeklyStats>({ totalHours: 0, daysWorked: 0, avgDaily: 0 });
  const [elapsedTime, setElapsedTime] = useState(0);

  useEffect(() => {
    if (!employee || !locationId) return;

    const fetchStats = async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Get today's sessions
      const { data: todaySessions } = await supabase
        .from('sessions')
        .select('total_seconds')
        .eq('employee_id', employee.id)
        .eq('status', 'completed')
        .gte('start_time', today.toISOString());

      const totalSecondsToday = todaySessions?.reduce((acc, s) => acc + (s.total_seconds || 0), 0) || 0;
      setHoursToday(Math.round((totalSecondsToday / 3600) * 100) / 100);

      // Get pending absences
      const { count } = await supabase
        .from('absences')
        .select('*', { count: 'exact', head: true })
        .eq('employee_id', employee.id)
        .eq('status', 'pending');

      setPendingAbsences(count || 0);

      // Get weekly stats
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);
      weekStart.setHours(0, 0, 0, 0);

      const { data: weekSessions } = await supabase
        .from('sessions')
        .select('total_seconds, start_time')
        .eq('employee_id', employee.id)
        .eq('status', 'completed')
        .gte('start_time', weekStart.toISOString());

      if (weekSessions) {
        const totalSeconds = weekSessions.reduce((acc, s) => acc + (s.total_seconds || 0), 0);
        const uniqueDays = new Set(weekSessions.map(s => new Date(s.start_time).toDateString())).size;
        
        setWeeklyStats({
          totalHours: Math.round((totalSeconds / 3600) * 100) / 100,
          daysWorked: uniqueDays,
          avgDaily: uniqueDays > 0 ? Math.round((totalSeconds / 3600 / uniqueDays) * 100) / 100 : 0
        });
      }
    };

    fetchStats();
  }, [employee, locationId]);

  useEffect(() => {
    if (!activeSession) {
      setElapsedTime(0);
      return;
    }

    const startTime = new Date(activeSession.start_time).getTime();
    
    const updateElapsed = () => {
      const now = Date.now();
      setElapsedTime(Math.floor((now - startTime) / 1000));
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  const formatElapsedTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
  };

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
      <div className="cyber-card text-center py-8">
        <DigitalClock size="xl" showDate />
        {isWorking && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <div className="pulse-dot" />
            <span className="text-lg text-primary font-medium">
              Trabajando desde: {new Date(activeSession?.start_time || '').toLocaleTimeString('es-ES')}
            </span>
          </div>
        )}
        {isWorking && (
          <p className="text-2xl font-display text-foreground mt-4">
            Tiempo transcurrido: <span className="neon-text">{formatElapsedTime(elapsedTime)}</span>
          </p>
        )}
      </div>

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
          value={employee?.vacation_days || 0}
          subtitle="días disponibles"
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
      <div className="cyber-card">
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
            <span className="text-muted-foreground">Progreso semanal</span>
            <span className="text-primary">{Math.round((weeklyStats.totalHours / 40) * 100)}%</span>
          </div>
          <div className="progress-bar">
            <div 
              className="progress-bar-fill transition-all duration-500"
              style={{ width: `${Math.min((weeklyStats.totalHours / 40) * 100, 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
