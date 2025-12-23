import { useState, useEffect, useMemo } from 'react';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Home, Stethoscope, Umbrella, HelpCircle, FileText, Users } from 'lucide-react';
import { format, isSameDay, isWithinInterval, parseISO, startOfMonth, endOfMonth, addMonths, subMonths, eachDayOfInterval, getDay, isWeekend, isSameMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface AbsenceWithEmployee {
  id: string;
  type: 'vacation' | 'permit' | 'other' | 'remote' | 'medical';
  start_date: string;
  end_date: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  employee_id: string;
  start_time: string | null;
  end_time: string | null;
  hours_absent: number | null;
  employee: {
    name: string;
    email: string | null;
  };
}

// Festivos 2025
const HOLIDAYS = [
  { month: 1, day: 1, name: 'Año Nuevo' },
  { month: 1, day: 6, name: 'Reyes Magos' },
  { month: 1, day: 29, name: 'San Valero (Zaragoza)' },
  { month: 1, day: 30, name: 'San Publicito' },
  { month: 3, day: 5, name: 'Cincomarzada (Zaragoza)' },
  { month: 4, day: 2, name: 'Jueves Santo' },
  { month: 4, day: 3, name: 'Viernes Santo' },
  { month: 4, day: 23, name: 'San Jorge' },
  { month: 5, day: 1, name: 'Día del Trabajador' },
  { month: 8, day: 15, name: 'Asunción de la Virgen' },
  { month: 10, day: 12, name: 'Día de la Hispanidad' },
  { month: 11, day: 2, name: 'Día de Todos los Santos' },
  { month: 12, day: 7, name: 'Día de la Constitución' },
  { month: 12, day: 8, name: 'Inmaculada Concepción' },
  { month: 12, day: 24, name: 'Nochebuena' },
  { month: 12, day: 25, name: 'Navidad' },
  { month: 12, day: 31, name: 'Nochevieja' },
];

const isHoliday = (date: Date) => {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return HOLIDAYS.some(h => h.month === month && h.day === day);
};

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function AbsenceCalendar() {
  const { locationId, employee } = useApp();
  const [absences, setAbsences] = useState<AbsenceWithEmployee[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const isAdmin = employee?.role === 'admin';

  useEffect(() => {
    if (locationId) fetchAbsences();
  }, [locationId, currentMonth]);

  const fetchAbsences = async () => {
    if (!locationId) return;

    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);

    const { data } = await supabase
      .from('absences')
      .select(`
        *,
        employee:employees!absences_employee_id_fkey (
          name,
          email
        )
      `)
      .eq('location_id', locationId)
      .in('status', ['approved', 'pending'])
      .gte('end_date', format(monthStart, 'yyyy-MM-dd'))
      .lte('start_date', format(monthEnd, 'yyyy-MM-dd'));

    setAbsences((data as AbsenceWithEmployee[]) || []);
  };

  const getAbsencesForDate = (date: Date) => {
    return absences.filter(absence => {
      const start = parseISO(absence.start_date);
      const end = parseISO(absence.end_date);
      return isWithinInterval(date, { start, end }) || isSameDay(date, start) || isSameDay(date, end);
    });
  };

  const getTypeIcon = (type: string, className?: string) => {
    switch (type) {
      case 'vacation': return <Umbrella className={cn("w-3 h-3", className)} />;
      case 'remote': return <Home className={cn("w-3 h-3", className)} />;
      case 'medical': return <Stethoscope className={cn("w-3 h-3", className)} />;
      case 'permit': return <FileText className={cn("w-3 h-3", className)} />;
      case 'other': return <HelpCircle className={cn("w-3 h-3", className)} />;
      default: return <CalendarIcon className={cn("w-3 h-3", className)} />;
    }
  };

  const getTypeBgColor = (type: string, isPending: boolean) => {
    if (isPending) {
      switch (type) {
        case 'vacation': return 'bg-primary/30 border-primary';
        case 'remote': return 'bg-cyan-500/30 border-cyan-500';
        case 'medical': return 'bg-orange-500/30 border-orange-500';
        case 'permit': return 'bg-blue-500/30 border-blue-500';
        case 'other': return 'bg-purple-500/30 border-purple-500';
        default: return 'bg-muted/30 border-muted';
      }
    }
    switch (type) {
      case 'vacation': return 'bg-primary text-primary-foreground';
      case 'remote': return 'bg-cyan-500 text-white';
      case 'medical': return 'bg-orange-500 text-white';
      case 'permit': return 'bg-blue-500 text-white';
      case 'other': return 'bg-purple-500 text-white';
      default: return 'bg-muted text-foreground';
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      vacation: 'Vacaciones',
      remote: 'Teletrabajo',
      medical: 'Ausencia médica',
      permit: 'Permiso',
      other: 'Otro'
    };
    return labels[type] || type;
  };

  // Build calendar grid (6 weeks max) - Starting on Monday
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    // getDay returns 0 for Sunday, we want Monday (1) to be 0
    const startDayOfWeek = getDay(monthStart);
    // Convert to Monday-based: Monday=0, Tuesday=1, ... Sunday=6
    const mondayBasedStartDay = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;
    
    // Get the first day to show (might be from previous month)
    const calendarStart = new Date(monthStart);
    calendarStart.setDate(calendarStart.getDate() - mondayBasedStartDay);
    
    // Always show 6 weeks (42 days) for consistent height
    const calendarEnd = new Date(calendarStart);
    calendarEnd.setDate(calendarEnd.getDate() + 41);
    
    return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  }, [currentMonth]);

  const selectedDateAbsences = selectedDate ? getAbsencesForDate(selectedDate) : [];

  return (
    <NeonCard className="p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
          <CalendarIcon className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Calendario de Ausencias del Equipo
          </h2>
          <p className="text-sm text-muted-foreground flex items-center gap-1">
            <Users className="w-4 h-4" />
            Vista general de todas las ausencias
          </p>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-3 rounded-lg bg-secondary border border-border hover:border-primary/50 transition-colors"
        >
          <ChevronLeft className="w-5 h-5 text-foreground" />
        </button>
        <h3 className="text-2xl font-display font-bold text-foreground capitalize">
          {format(currentMonth, 'MMMM yyyy', { locale: es })}
        </h3>
        <button
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-3 rounded-lg bg-secondary border border-border hover:border-primary/50 transition-colors"
        >
          <ChevronRight className="w-5 h-5 text-foreground" />
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 mb-6 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
            <Umbrella className="w-3 h-3 text-primary-foreground" />
          </div>
          <span className="text-muted-foreground">Vacaciones</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center">
            <Home className="w-3 h-3 text-white" />
          </div>
          <span className="text-muted-foreground">Teletrabajo</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-orange-500 flex items-center justify-center">
            <Stethoscope className="w-3 h-3 text-white" />
          </div>
          <span className="text-muted-foreground">Médico</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-purple-500 flex items-center justify-center">
            <HelpCircle className="w-3 h-3 text-white" />
          </div>
          <span className="text-muted-foreground">Otro</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full border-2 border-dashed border-primary bg-primary/20" />
          <span className="text-muted-foreground">Pendiente</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded bg-destructive/20" />
          <span className="text-muted-foreground">Festivo</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Calendar Grid - Takes 2 columns on xl */}
        <div className="xl:col-span-2">
          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {DAY_NAMES.map((day) => (
              <div key={day} className="text-center text-sm font-semibold text-muted-foreground py-2">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar days */}
          <TooltipProvider>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day) => {
                const dayAbsences = getAbsencesForDate(day);
                const isCurrentMonth = isSameMonth(day, currentMonth);
                const isToday = isSameDay(day, new Date());
                const isSelected = selectedDate && isSameDay(day, selectedDate);
                const isWeekendDay = isWeekend(day);
                const isHolidayDay = isHoliday(day);

                return (
                  <div
                    key={day.toISOString()}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "min-h-[100px] p-2 rounded-lg border transition-all cursor-pointer",
                      isCurrentMonth ? "bg-secondary/30" : "bg-secondary/10 opacity-50",
                      isWeekendDay && isCurrentMonth && "bg-muted/30",
                      isHolidayDay && isCurrentMonth && "bg-destructive/10",
                      isSelected && "ring-2 ring-primary",
                      isToday && "border-primary",
                      !isSelected && "border-border/50 hover:border-primary/30"
                    )}
                  >
                    {/* Day number */}
                    <div className={cn(
                      "text-sm font-medium mb-1",
                      isToday && "text-primary font-bold",
                      isHolidayDay && isCurrentMonth && "text-destructive",
                      !isCurrentMonth && "text-muted-foreground/50"
                    )}>
                      {format(day, 'd')}
                    </div>

                    {/* Absences for this day */}
                    <div className="space-y-1">
                      {dayAbsences.slice(0, 3).map((absence) => {
                        const isPending = absence.status === 'pending';
                        return (
                          <Tooltip key={absence.id}>
                            <TooltipTrigger asChild>
                              <div
                                className={cn(
                                  "flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] truncate border",
                                  getTypeBgColor(absence.type, isPending),
                                  isPending && "border-dashed animate-pulse"
                                )}
                              >
                                {getTypeIcon(absence.type)}
                                <span className="truncate font-medium">
                                  {absence.employee.name.split(' ')[0]}
                                </span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="bg-card border-border max-w-xs">
                              <div className="space-y-1">
                                <p className="font-semibold">{absence.employee.name}</p>
                                <p className="text-sm">{getTypeLabel(absence.type)}</p>
                                <p className="text-xs text-muted-foreground">
                                  {format(parseISO(absence.start_date), 'd MMM', { locale: es })} - {format(parseISO(absence.end_date), 'd MMM', { locale: es })}
                                </p>
                                {absence.type === 'medical' && absence.start_time && (
                                  <p className="text-xs text-orange-400">
                                    {absence.start_time} - {absence.end_time || '?'}
                                  </p>
                                )}
                                {absence.reason && (
                                  <p className="text-xs text-muted-foreground italic">"{absence.reason}"</p>
                                )}
                                <p className={cn(
                                  "text-xs font-medium",
                                  isPending ? "text-yellow-400" : "text-green-400"
                                )}>
                                  {isPending ? '⏳ Pendiente' : '✓ Aprobada'}
                                </p>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                      {dayAbsences.length > 3 && (
                        <div className="text-[10px] text-muted-foreground text-center">
                          +{dayAbsences.length - 3} más
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </TooltipProvider>
        </div>

        {/* Selected date details - Takes 1 column on xl */}
        <div className="bg-secondary/50 rounded-lg p-4 border border-border">
          <h4 className="font-display font-bold text-foreground mb-4 text-lg">
            Detalles del día
          </h4>
          
          {selectedDate ? (
            <>
              <div className="mb-4 pb-4 border-b border-border">
                <p className="text-xl font-bold text-foreground capitalize">
                  {format(selectedDate, "EEEE", { locale: es })}
                </p>
                <p className="text-2xl neon-text font-display">
                  {format(selectedDate, "d 'de' MMMM", { locale: es })}
                </p>
                {isHoliday(selectedDate) && (
                  <NeonBadge variant="danger" className="mt-2">Festivo</NeonBadge>
                )}
              </div>
              
              {selectedDateAbsences.length > 0 ? (
                <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                  {selectedDateAbsences.map((absence) => {
                    const isPending = absence.status === 'pending';
                    return (
                      <div
                        key={absence.id}
                        className={cn(
                          "p-3 rounded-lg border-l-4 transition-all",
                          isPending && 'animate-pulse',
                          absence.type === 'vacation' ? 'border-l-primary bg-primary/10' :
                          absence.type === 'remote' ? 'border-l-cyan-500 bg-cyan-500/10' :
                          absence.type === 'medical' ? 'border-l-orange-500 bg-orange-500/10' :
                          'border-l-purple-500 bg-purple-500/10'
                        )}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-foreground">
                            {absence.employee.name}
                          </span>
                          <NeonBadge variant={isPending ? 'warning' : 'success'} className="text-[10px]">
                            {isPending ? 'Pendiente' : 'Aprobada'}
                          </NeonBadge>
                        </div>
                        <div className="flex items-center gap-2 mb-1">
                          {getTypeIcon(absence.type, absence.type === 'vacation' ? 'text-primary' : 
                            absence.type === 'remote' ? 'text-cyan-500' : 
                            absence.type === 'medical' ? 'text-orange-500' : 'text-purple-500')}
                          <span className={cn(
                            "text-sm",
                            absence.type === 'vacation' ? 'text-primary' :
                            absence.type === 'remote' ? 'text-cyan-500' :
                            absence.type === 'medical' ? 'text-orange-500' : 'text-purple-500'
                          )}>
                            {getTypeLabel(absence.type)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {format(parseISO(absence.start_date), 'dd/MM')} - {format(parseISO(absence.end_date), 'dd/MM')} ({absence.days} días)
                        </p>
                        {absence.type === 'medical' && absence.start_time && (
                          <p className="text-xs text-orange-400 mt-1">
                            Horario: {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
                          </p>
                        )}
                        {absence.reason && (
                          <p className="text-xs text-muted-foreground mt-1 italic">"{absence.reason}"</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <CalendarIcon className="w-12 h-12 mb-2 opacity-30" />
                  <p className="text-center">No hay ausencias programadas para este día</p>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
              <CalendarIcon className="w-16 h-16 mb-4 opacity-20" />
              <p className="text-center text-lg">Selecciona un día del calendario</p>
              <p className="text-center text-sm mt-1">para ver los detalles de las ausencias</p>
            </div>
          )}
        </div>
      </div>
    </NeonCard>
  );
}
