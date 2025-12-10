import { useState, useEffect } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Home, Stethoscope, Umbrella, HelpCircle } from 'lucide-react';
import { format, isSameDay, isWithinInterval, parseISO, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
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

// Holidays: Dec 24, 25, 31 and Jan 25
const HOLIDAYS = [
  { month: 12, day: 24 },
  { month: 12, day: 25 },
  { month: 12, day: 31 },
  { month: 1, day: 25 },
];

const isHoliday = (date: Date) => {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return HOLIDAYS.some(h => h.month === month && h.day === day);
};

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
      case 'vacation': return <Umbrella className={cn("w-4 h-4", className)} />;
      case 'remote': return <Home className={cn("w-4 h-4", className)} />;
      case 'medical': return <Stethoscope className={cn("w-4 h-4", className)} />;
      case 'other': return <HelpCircle className={cn("w-4 h-4", className)} />;
      default: return <CalendarIcon className={cn("w-4 h-4", className)} />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'vacation': return 'text-primary';
      case 'remote': return 'text-cyan-400';
      case 'medical': return 'text-orange-400';
      case 'other': return 'text-purple-400';
      default: return 'text-muted-foreground';
    }
  };

  const getTypeBgColor = (type: string) => {
    switch (type) {
      case 'vacation': return 'bg-primary/20 border-primary/40';
      case 'remote': return 'bg-cyan-400/20 border-cyan-400/40';
      case 'medical': return 'bg-orange-400/20 border-orange-400/40';
      case 'other': return 'bg-purple-400/20 border-purple-400/40';
      default: return 'bg-muted border-border';
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      vacation: 'Vacaciones',
      remote: 'Teletrabajo',
      medical: 'Ausencia médica',
      other: 'Otro'
    };
    return labels[type] || type;
  };

  const datesWithAbsences = absences.flatMap(absence => {
    const dates: Date[] = [];
    const start = parseISO(absence.start_date);
    const end = parseISO(absence.end_date);
    let current = new Date(start);
    while (current <= end) {
      dates.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }
    return dates;
  });

  const pendingDates = absences
    .filter(a => a.status === 'pending')
    .flatMap(absence => {
      const dates: Date[] = [];
      const start = parseISO(absence.start_date);
      const end = parseISO(absence.end_date);
      let current = new Date(start);
      while (current <= end) {
        dates.push(new Date(current));
        current.setDate(current.getDate() + 1);
      }
      return dates;
    });

  const holidayDates = (() => {
    const dates: Date[] = [];
    const year = currentMonth.getFullYear();
    HOLIDAYS.forEach(h => {
      dates.push(new Date(year, h.month - 1, h.day));
      if (h.month === 1) {
        dates.push(new Date(year + 1, h.month - 1, h.day));
      }
    });
    return dates;
  })();

  const selectedDateAbsences = selectedDate ? getAbsencesForDate(selectedDate) : [];

  return (
    <NeonCard>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
          <CalendarIcon className="w-5 h-5 text-primary" />
        </div>
        <h2 className="text-xl font-display font-bold text-foreground">
          Calendario del Equipo
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calendar */}
        <div className="flex flex-col items-center">
          <div className="flex items-center justify-between w-full mb-4">
            <button
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="p-2 rounded-lg bg-secondary border border-border hover:border-primary/50 transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-foreground" />
            </button>
            <h3 className="text-lg font-display font-bold text-foreground capitalize">
              {format(currentMonth, 'MMMM yyyy', { locale: es })}
            </h3>
            <button
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              className="p-2 rounded-lg bg-secondary border border-border hover:border-primary/50 transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-foreground" />
            </button>
          </div>

          <style>{`
            @keyframes blink-pending {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.4; }
            }
            .pending-day {
              animation: blink-pending 1.5s ease-in-out infinite;
            }
          `}</style>

          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            month={currentMonth}
            onMonthChange={setCurrentMonth}
            weekStartsOn={1}
            className="pointer-events-auto"
            modifiers={{
              hasAbsence: datesWithAbsences,
              pending: pendingDates,
              holiday: holidayDates,
            }}
            modifiersStyles={{
              hasAbsence: {
                backgroundColor: 'hsl(var(--primary) / 0.15)',
                borderRadius: '50%',
              },
              holiday: {
                backgroundColor: 'hsl(0 70% 50% / 0.2)',
                borderRadius: '50%',
              },
            }}
            modifiersClassNames={{
              pending: 'pending-day',
            }}
            classNames={{
              months: "flex flex-col",
              month: "space-y-4",
              caption: "hidden",
              nav: "hidden",
              table: "w-full border-collapse",
              head_row: "flex justify-around",
              head_cell: "text-muted-foreground rounded-md w-10 font-normal text-[0.8rem]",
              row: "flex w-full mt-2 justify-around",
              cell: cn(
                "h-10 w-10 text-center text-sm p-0 relative",
                "[&:has([aria-selected])]:bg-primary/20 rounded-full"
              ),
              day: cn(
                "h-10 w-10 p-0 font-normal rounded-full",
                "hover:bg-secondary transition-colors",
                "aria-selected:bg-primary aria-selected:text-primary-foreground"
              ),
              day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
              day_today: "border-2 border-primary",
              day_outside: "text-muted-foreground opacity-50",
              day_disabled: "text-muted-foreground opacity-50",
            }}
          />

          {/* Legend */}
          <div className="flex flex-wrap gap-4 mt-4 text-sm">
            <div className="flex items-center gap-2">
              <Umbrella className="w-4 h-4 text-primary" />
              <span className="text-muted-foreground">Vacaciones</span>
            </div>
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-cyan-400" />
              <span className="text-muted-foreground">Teletrabajo</span>
            </div>
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-orange-400" />
              <span className="text-muted-foreground">Médico</span>
            </div>
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-purple-400" />
              <span className="text-muted-foreground">Otro</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full bg-destructive/30" />
              <span className="text-muted-foreground">Festivo</span>
            </div>
          </div>
        </div>

        {/* Selected date details */}
        <div className="bg-secondary rounded-lg p-4 border border-border min-h-[300px]">
          {selectedDate ? (
            <>
              <h3 className="font-display font-bold text-foreground mb-4 capitalize">
                {format(selectedDate, "EEEE, d 'de' MMMM", { locale: es })}
                {isHoliday(selectedDate) && (
                  <span className="ml-2 text-destructive text-sm">(Festivo)</span>
                )}
              </h3>
              
              {selectedDateAbsences.length > 0 ? (
                <div className="space-y-3">
                  <TooltipProvider>
                    {selectedDateAbsences.map((absence) => (
                      <Tooltip key={absence.id}>
                        <TooltipTrigger asChild>
                          <div
                            className={cn(
                              "p-3 rounded-lg border-l-4 cursor-pointer transition-all",
                              absence.status === 'pending' && 'animate-pulse',
                              absence.type === 'vacation' ? 'border-l-primary bg-primary/10' :
                              absence.type === 'remote' ? 'border-l-cyan-400 bg-cyan-400/10' :
                              absence.type === 'medical' ? 'border-l-orange-400 bg-orange-400/10' :
                              'border-l-purple-400 bg-purple-400/10'
                            )}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <div className="flex items-center gap-2">
                                {getTypeIcon(absence.type, getTypeColor(absence.type))}
                                <span className="font-medium text-foreground">
                                  {isAdmin ? absence.employee.name : (absence.employee_id === employee?.id ? 'Tú' : absence.employee.name)}
                                </span>
                              </div>
                              <NeonBadge variant={absence.status === 'approved' ? 'success' : 'warning'}>
                                {absence.status === 'approved' ? 'Aprobada' : 'Pendiente'}
                              </NeonBadge>
                            </div>
                            <p className={cn("text-sm", getTypeColor(absence.type))}>
                              {getTypeLabel(absence.type)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {format(parseISO(absence.start_date), 'dd/MM')} - {format(parseISO(absence.end_date), 'dd/MM')} ({absence.days} días)
                            </p>
                            {absence.reason && (
                              <p className="text-xs text-muted-foreground mt-1 italic">"{absence.reason}"</p>
                            )}
                          </div>
                        </TooltipTrigger>
                        {absence.type === 'medical' && absence.start_time && (
                          <TooltipContent className="bg-card border-border">
                            <p className="text-sm">
                              <span className="font-semibold">Horario ausente:</span> {absence.start_time} - {absence.end_time || '?'}
                              {absence.hours_absent && <span> ({absence.hours_absent}h)</span>}
                            </p>
                          </TooltipContent>
                        )}
                      </Tooltip>
                    ))}
                  </TooltipProvider>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-48 text-muted-foreground">
                  <CalendarIcon className="w-12 h-12 mb-2 opacity-30" />
                  <p>Sin ausencias para esta fecha</p>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <CalendarIcon className="w-12 h-12 mb-2 opacity-30" />
              <p>Selecciona una fecha para ver detalles</p>
            </div>
          )}
        </div>
      </div>
    </NeonCard>
  );
}