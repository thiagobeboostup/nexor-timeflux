import { useState, useEffect } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import { format, isSameDay, isWithinInterval, parseISO, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';

interface AbsenceWithEmployee {
  id: string;
  type: 'vacation' | 'permit' | 'other';
  start_date: string;
  end_date: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  employee_id: string;
  employee: {
    name: string;
    email: string | null;
  };
}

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

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'vacation': return 'bg-primary/80';
      case 'permit': return 'bg-yellow-500/80';
      case 'other': return 'bg-blue-500/80';
      default: return 'bg-muted';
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

  const datesWithAbsences = absences.flatMap(absence => {
    const dates: Date[] = [];
    const start = parseISO(absence.start_date);
    const end = parseISO(absence.end_date);
    let current = start;
    while (current <= end) {
      dates.push(new Date(current));
      current = new Date(current.setDate(current.getDate() + 1));
    }
    return dates;
  });

  const selectedDateAbsences = selectedDate ? getAbsencesForDate(selectedDate) : [];

  return (
    <NeonCard>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
          <CalendarIcon className="w-5 h-5 text-primary" />
        </div>
        <h2 className="text-xl font-display font-bold text-foreground">
          Calendario de Ausencias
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

          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            month={currentMonth}
            onMonthChange={setCurrentMonth}
            className="pointer-events-auto"
            modifiers={{
              hasAbsence: datesWithAbsences,
            }}
            modifiersStyles={{
              hasAbsence: {
                backgroundColor: 'hsl(var(--primary) / 0.2)',
                borderRadius: '50%',
              },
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
              <div className="w-3 h-3 rounded-full bg-primary/80" />
              <span className="text-muted-foreground">Vacaciones</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
              <span className="text-muted-foreground">Permiso</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-500/80" />
              <span className="text-muted-foreground">Otro</span>
            </div>
          </div>
        </div>

        {/* Selected date details */}
        <div className="bg-secondary rounded-lg p-4 border border-border min-h-[300px]">
          {selectedDate ? (
            <>
              <h3 className="font-display font-bold text-foreground mb-4 capitalize">
                {format(selectedDate, "EEEE, d 'de' MMMM", { locale: es })}
              </h3>
              
              {selectedDateAbsences.length > 0 ? (
                <div className="space-y-3">
                  {selectedDateAbsences.map((absence) => (
                    <div
                      key={absence.id}
                      className={cn(
                        "p-3 rounded-lg border-l-4",
                        absence.type === 'vacation' ? 'border-l-primary bg-primary/10' :
                        absence.type === 'permit' ? 'border-l-yellow-500 bg-yellow-500/10' :
                        'border-l-blue-500 bg-blue-500/10'
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-foreground">
                          {isAdmin ? absence.employee.name : (absence.employee_id === employee?.id ? 'Tú' : absence.employee.name)}
                        </span>
                        <NeonBadge variant={absence.status === 'approved' ? 'success' : 'warning'}>
                          {absence.status === 'approved' ? 'Aprobada' : 'Pendiente'}
                        </NeonBadge>
                      </div>
                      <p className="text-sm text-primary">
                        {getTypeLabel(absence.type)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(parseISO(absence.start_date), 'dd/MM')} - {format(parseISO(absence.end_date), 'dd/MM')} ({absence.days} días)
                      </p>
                      {absence.reason && (
                        <p className="text-xs text-muted-foreground mt-1 italic">"{absence.reason}"</p>
                      )}
                    </div>
                  ))}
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