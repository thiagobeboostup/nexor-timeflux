import { useState, useEffect } from 'react';
import { Play, Square } from 'lucide-react';
import { NeonClock } from '@/components/ui/NeonClock';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonButton } from '@/components/ui/NeonButton';
import { NeonTable } from '@/components/ui/NeonTable';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { useApp } from '@/contexts/AppContext';
import { useSessionTimer } from '@/hooks/useSessionTimer';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { formatDate, formatTime, formatSecondsShort } from '@/lib/dateUtils';

interface SessionRecord {
  id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
}

export default function TimeControl() {
  const { employee, activeSession, isWorking, refreshActiveSession, locationId } = useApp();
  const { formatElapsedTime } = useSessionTimer(activeSession?.start_time || null);
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (employee) fetchHistory();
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
    if (!employee || !locationId || isWorking) return;
    setIsLoading(true);

    try {
      // Double-check no active session exists
      const { data: existingActive } = await supabase
        .from('sessions')
        .select('id')
        .eq('employee_id', employee.id)
        .eq('status', 'active')
        .maybeSingle();

      if (existingActive) {
        toast({
          title: "Sesión activa existente",
          description: "Ya tienes una sesión de trabajo activa",
          variant: "destructive"
        });
        await refreshActiveSession();
        setIsLoading(false);
        return;
      }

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
      await supabase
        .from('attendance')
        .insert({
          session_id: session.id,
          action: 'entry'
        });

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
      await supabase
        .from('attendance')
        .insert({
          session_id: activeSession.id,
          action: 'exit'
        });

      await refreshActiveSession();
      await fetchHistory();

      toast({
        title: "Salida registrada",
        description: `Has trabajado ${formatSecondsShort(totalSeconds)}`,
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

  const columns = [
    { 
      key: 'date', 
      header: 'Fecha',
      render: (session: SessionRecord) => formatDate(session.start_time)
    },
    { 
      key: 'entry', 
      header: 'Entrada',
      render: (session: SessionRecord) => formatTime(session.start_time)
    },
    { 
      key: 'exit', 
      header: 'Salida',
      render: (session: SessionRecord) => session.end_time ? formatTime(session.end_time) : '---'
    },
    { 
      key: 'total', 
      header: 'Total',
      render: (session: SessionRecord) => (
        <span className="neon-text font-medium">
          {session.total_seconds > 0 ? formatSecondsShort(session.total_seconds) : '---'}
        </span>
      )
    },
    { 
      key: 'status', 
      header: 'Estado',
      render: (session: SessionRecord) => (
        <NeonBadge variant={session.status === 'active' ? 'primary' : 'secondary'}>
          {session.status === 'active' ? 'Activo' : 'Completado'}
        </NeonBadge>
      )
    }
  ];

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
      <NeonCard className="text-center py-12">
        <NeonClock size="xl" showDate />

        {isWorking && activeSession && (
          <div className="mt-8 space-y-4">
            <div className="flex items-center justify-center gap-3">
              <div className="pulse-dot" />
              <span className="text-lg text-primary font-medium">
                Trabajando desde: {formatTime(activeSession.start_time)}
              </span>
            </div>
            <p className="text-3xl font-display text-foreground">
              Tiempo transcurrido: <span className="neon-text">{formatElapsedTime()}</span>
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-center gap-6 mt-10">
          {!isWorking ? (
            <NeonButton
              onClick={handleClockIn}
              isLoading={isLoading}
              icon={<Play className="w-6 h-6" />}
              size="lg"
            >
              Entrar
            </NeonButton>
          ) : (
            <NeonButton
              onClick={handleClockOut}
              isLoading={isLoading}
              variant="danger"
              icon={<Square className="w-6 h-6" />}
              size="lg"
            >
              Salir
            </NeonButton>
          )}
        </div>
      </NeonCard>

      {/* History Table */}
      <NeonCard>
        <h2 className="text-xl font-display font-bold text-foreground mb-6">
          Historial de Sesiones
        </h2>
        <NeonTable
          columns={columns}
          data={history}
          keyExtractor={(s) => s.id}
          emptyMessage="No hay sesiones registradas"
        />
      </NeonCard>
    </div>
  );
}
