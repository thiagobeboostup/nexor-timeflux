import { useState, useEffect } from 'react';
import { Play, Square, Clock, Calendar } from 'lucide-react';
import { DigitalClock } from '@/components/ui/DigitalClock';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface SessionRecord {
  id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
}

export default function TimeControl() {
  const { employee, activeSession, isWorking, refreshActiveSession, locationId } = useApp();
  const [elapsedTime, setElapsedTime] = useState(0);
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);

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

  useEffect(() => {
    if (!employee) return;
    fetchHistory();
  }, [employee]);

  const fetchHistory = async () => {
    if (!employee) return;

    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('employee_id', employee.id)
      .order('start_time', { ascending: false })
      .limit(10);

    if (error) {
      console.error('Error fetching history:', error);
      return;
    }

    setHistory(data as SessionRecord[]);
  };

  const handleClockIn = async () => {
    if (!employee || !locationId) return;
    setIsLoading(true);

    try {
      // Create session
      const { data: session, error: sessionError } = await supabase
        .from('sessions')
        .insert({
          employee_id: employee.id,
          location_id: locationId,
          status: 'active'
        })
        .select()
        .single();

      if (sessionError) throw sessionError;

      // Create attendance record
      const { error: attendanceError } = await supabase
        .from('attendance')
        .insert({
          session_id: session.id,
          action: 'entry'
        });

      if (attendanceError) throw attendanceError;

      await refreshActiveSession();
      await fetchHistory();

      toast({
        title: "Entrada registrada",
        description: "Has iniciado tu jornada laboral",
      });
    } catch (error) {
      console.error('Error clocking in:', error);
      toast({
        title: "Error",
        description: "No se pudo registrar la entrada",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeSession) return;
    setIsLoading(true);

    try {
      const endTime = new Date();
      const startTime = new Date(activeSession.start_time);
      const totalSeconds = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);

      // Update session
      const { error: sessionError } = await supabase
        .from('sessions')
        .update({
          end_time: endTime.toISOString(),
          total_seconds: totalSeconds,
          status: 'completed'
        })
        .eq('id', activeSession.id);

      if (sessionError) throw sessionError;

      // Create attendance record
      const { error: attendanceError } = await supabase
        .from('attendance')
        .insert({
          session_id: activeSession.id,
          action: 'exit'
        });

      if (attendanceError) throw attendanceError;

      await refreshActiveSession();
      await fetchHistory();

      toast({
        title: "Salida registrada",
        description: `Has trabajado ${formatTime(totalSeconds)}`,
      });
    } catch (error) {
      console.error('Error clocking out:', error);
      toast({
        title: "Error",
        description: "No se pudo registrar la salida",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const formatTimeOnly = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">
          Control <span className="neon-text">Horario</span>
        </h1>
        <p className="text-muted-foreground mt-1">
          Registra tu entrada y salida
        </p>
      </div>

      {/* Main Clock Section */}
      <div className="cyber-card text-center py-12">
        <DigitalClock size="xl" showDate />

        {isWorking && (
          <div className="mt-8 space-y-4">
            <div className="flex items-center justify-center gap-3">
              <div className="pulse-dot" />
              <span className="text-lg text-primary font-medium">
                Trabajando desde: {formatTimeOnly(activeSession?.start_time || '')}
              </span>
            </div>
            <p className="text-3xl font-display text-foreground">
              Tiempo transcurrido: <span className="neon-text">{formatTime(elapsedTime)}</span>
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-center gap-6 mt-10">
          {!isWorking ? (
            <button
              onClick={handleClockIn}
              disabled={isLoading}
              className="cyber-btn flex items-center gap-3 text-lg disabled:opacity-50"
            >
              <Play className="w-6 h-6" />
              Entrar
            </button>
          ) : (
            <button
              onClick={handleClockOut}
              disabled={isLoading}
              className="cyber-btn-danger flex items-center gap-3 text-lg disabled:opacity-50"
            >
              <Square className="w-6 h-6" />
              Salir
            </button>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="cyber-card">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Calendar className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Historial de Sesiones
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
                <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Estado</th>
              </tr>
            </thead>
            <tbody>
              {history.map((session) => (
                <tr key={session.id} className="border-b border-border/50 hover:bg-secondary/50 transition-colors">
                  <td className="py-3 px-4 text-sm text-foreground">
                    {formatDate(session.start_time)}
                  </td>
                  <td className="py-3 px-4 text-sm text-foreground">
                    {formatTimeOnly(session.start_time)}
                  </td>
                  <td className="py-3 px-4 text-sm text-foreground">
                    {session.end_time ? formatTimeOnly(session.end_time) : '---'}
                  </td>
                  <td className="py-3 px-4 text-sm font-medium neon-text">
                    {session.total_seconds > 0 ? formatTime(session.total_seconds) : '---'}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      session.status === 'active' 
                        ? 'bg-primary/20 text-primary' 
                        : 'bg-muted text-muted-foreground'
                    }`}>
                      {session.status === 'active' ? 'Activo' : 'Completado'}
                    </span>
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    No hay sesiones registradas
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
