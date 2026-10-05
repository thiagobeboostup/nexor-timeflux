import { useState, useEffect } from 'react';
import { Play, Square, Pencil } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface SessionRecord {
  id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
  title: string | null;
}

type SessionRecordRow = SessionRecord & { _kind: 'entry' | 'exit'; _key: string };

const toRows = (list: SessionRecord[], newestFirst: boolean): SessionRecordRow[] =>
  list.flatMap((s) => {
    const entry = { ...s, _kind: 'entry' as const, _key: `${s.id}-in` };
    if (!s.end_time) return [entry];
    const exit = { ...s, _kind: 'exit' as const, _key: `${s.id}-out` };
    return newestFirst ? [exit, entry] : [entry, exit];
  });

export default function TimeControl() {
  const { employee, activeSession, isWorking, refreshActiveSession, locationId } = useApp();
  const { formatElapsedTime } = useSessionTimer(activeSession?.start_time || null);
  const [history, setHistory] = useState<SessionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showTitleDialog, setShowTitleDialog] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [actionType, setActionType] = useState<'entry' | 'exit' | 'edit'>('entry');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);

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

  const openTitleDialog = (type: 'entry' | 'exit') => {
    setActionType(type);
    setSessionTitle('');
    setShowTitleDialog(true);
  };

  const openEditTitleDialog = (session: SessionRecord) => {
    setActionType('edit');
    setEditingSessionId(session.id);
    setSessionTitle(session.title || '');
    setShowTitleDialog(true);
  };

  const handleConfirmAction = async () => {
    setShowTitleDialog(false);
    if (actionType === 'entry') {
      await performClockIn();
    } else if (actionType === 'exit') {
      await performClockOut();
    } else if (actionType === 'edit') {
      await performEditTitle();
    }
  };

  const performEditTitle = async () => {
    if (!editingSessionId) return;
    setIsLoading(true);

    try {
      const { error } = await supabase
        .from('sessions')
        .update({ title: sessionTitle.trim() || null })
        .eq('id', editingSessionId);

      if (error) throw error;

      await fetchHistory();
      toast({
        title: "Título actualizado",
        description: "El título de la sesión ha sido modificado",
      });
    } catch (error) {
      console.error('Error updating title:', error);
      toast({
        title: "Error",
        description: "No se pudo actualizar el título",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
      setEditingSessionId(null);
    }
  };

  const performClockIn = async () => {
    if (!employee || !locationId || isWorking) return;
    setIsLoading(true);

    try {
      // Close any existing active sessions first (handle orphaned sessions)
      const { data: existingActive } = await supabase
        .from('sessions')
        .select('id')
        .eq('employee_id', employee.id)
        .eq('status', 'active');

      if (existingActive && existingActive.length > 0) {
        // Close all existing active sessions
        for (const session of existingActive) {
          await supabase
            .from('sessions')
            .update({
              status: 'completed',
              end_time: new Date().toISOString(),
              total_seconds: 0
            })
            .eq('id', session.id);
        }
        console.log(`Closed ${existingActive.length} orphaned sessions before new clock-in`);
      }

      // Create session with title
      const { data: session, error: sessionError } = await supabase
        .from('sessions')
        .insert({
          employee_id: employee.id,
          location_id: locationId,
          status: 'active',
          title: sessionTitle.trim() || null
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
        description: sessionTitle.trim() ? `Sesión: ${sessionTitle}` : "Has iniciado tu jornada laboral",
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

  const performClockOut = async () => {
    if (!activeSession) return;
    setIsLoading(true);

    try {
      const endTime = new Date();
      const startTime = new Date(activeSession.start_time);
      const totalSeconds = Math.floor((endTime.getTime() - startTime.getTime()) / 1000);

      // Update session with title if provided
      const updateData: Record<string, unknown> = {
        end_time: endTime.toISOString(),
        total_seconds: totalSeconds,
        status: 'completed'
      };
      
      // If user provided a title on exit, update it
      if (sessionTitle.trim()) {
        updateData.title = sessionTitle.trim();
      }

      const { error: sessionError } = await supabase
        .from('sessions')
        .update(updateData)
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
      key: 'title', 
      header: 'Título',
      render: (session: SessionRecordRow) => (
        <span className="text-foreground">
          {session._kind === 'exit' ? 'Salida' : 'Entrada'}
        </span>
      )
    },
    { 
      key: 'date', 
      header: 'Fecha',
      render: (session: SessionRecordRow) => formatDate(session.start_time)
    },
    { 
      key: 'entry', 
      header: 'Entrada',
      render: (session: SessionRecordRow) => session._kind === 'entry' ? formatTime(session.start_time) : '---'
    },
    { 
      key: 'exit', 
      header: 'Salida',
      render: (session: SessionRecordRow) => session._kind === 'exit' && session.end_time ? formatTime(session.end_time) : '---'
    },
    { 
      key: 'total', 
      header: 'Total',
      render: (session: SessionRecordRow) => (
        <span className="neon-text font-medium">
          {session._kind === 'exit' && session.total_seconds > 0 ? formatSecondsShort(session.total_seconds) : '---'}
        </span>
      )
    },
    { 
      key: 'status', 
      header: 'Estado',
      render: (session: SessionRecordRow) => (
        <NeonBadge variant={session.status === 'active' ? 'primary' : 'secondary'}>
          {session.status === 'active' ? 'Activo' : 'Completado'}
        </NeonBadge>
      )
    },
    { 
      key: 'actions', 
      header: '',
      render: (session: SessionRecordRow) => session.status === 'completed' ? (
        <button
          onClick={() => openEditTitleDialog(session)}
          className="p-1.5 text-muted-foreground hover:text-primary transition-colors"
          title="Editar título"
        >
          <Pencil className="w-4 h-4" />
        </button>
      ) : null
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
              onClick={() => openTitleDialog('entry')}
              isLoading={isLoading}
              icon={<Play className="w-6 h-6" />}
              size="lg"
            >
              Entrar
            </NeonButton>
          ) : (
            <NeonButton
              onClick={() => openTitleDialog('exit')}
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

      {/* Title Dialog */}
      <Dialog open={showTitleDialog} onOpenChange={setShowTitleDialog}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              {actionType === 'entry' ? 'Registrar Entrada' : actionType === 'exit' ? 'Registrar Salida' : 'Editar Título'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground mb-2 block">
                Título de la sesión (opcional)
              </label>
              <Input
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="Ej: Trabajo en proyecto X"
                className="bg-secondary border-border"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmAction();
                }}
              />
            </div>
            <div className="flex justify-end gap-3">
              <NeonButton
                variant="outline"
                onClick={() => setShowTitleDialog(false)}
              >
                Cancelar
              </NeonButton>
              <NeonButton
                onClick={handleConfirmAction}
                variant={actionType === 'exit' ? 'danger' : 'primary'}
              >
                {actionType === 'entry' ? 'Entrar' : actionType === 'exit' ? 'Salir' : 'Guardar'}
              </NeonButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* History Table */}
      <NeonCard>
        <h2 className="text-xl font-display font-bold text-foreground mb-6">
          Historial de Sesiones
        </h2>
        <NeonTable
          columns={columns}
          data={toRows(history, true)}
          keyExtractor={(s) => s._key}
          emptyMessage="No hay sesiones registradas"
        />
      </NeonCard>
    </div>
  );
}
