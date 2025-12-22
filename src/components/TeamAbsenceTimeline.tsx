import { useState, useEffect, useMemo } from 'react';
import { NeonCard } from '@/components/ui/NeonCard';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Home, Stethoscope, Umbrella, HelpCircle, FileText } from 'lucide-react';
import { format, isSameDay, isWithinInterval, parseISO, startOfMonth, endOfMonth, addMonths, subMonths, eachDayOfInterval, getDay, isWeekend } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';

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
    id: string;
    name: string;
    email: string | null;
  };
}

interface Employee {
  id: string;
  name: string;
  email: string | null;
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

const DAY_LABELS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

export function TeamAbsenceTimeline() {
  const { locationId } = useApp();
  const [absences, setAbsences] = useState<AbsenceWithEmployee[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    if (locationId) {
      fetchAbsences();
      fetchEmployees();
    }
  }, [locationId, currentMonth]);

  const fetchEmployees = async () => {
    if (!locationId) return;

    const { data } = await supabase
      .from('employees')
      .select('id, name, email')
      .eq('location_id', locationId)
      .order('name');

    setEmployees((data as Employee[]) || []);
  };

  const fetchAbsences = async () => {
    if (!locationId) return;

    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);

    const { data } = await supabase
      .from('absences')
      .select(`
        *,
        employee:employees!absences_employee_id_fkey (
          id,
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

  const daysInMonth = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const getAbsenceForEmployeeOnDate = (employeeId: string, date: Date): AbsenceWithEmployee | null => {
    return absences.find(absence => {
      if (absence.employee_id !== employeeId) return false;
      const start = parseISO(absence.start_date);
      const end = parseISO(absence.end_date);
      return isWithinInterval(date, { start, end }) || isSameDay(date, start) || isSameDay(date, end);
    }) || null;
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'vacation': return <Umbrella className="w-3 h-3" />;
      case 'remote': return <Home className="w-3 h-3" />;
      case 'medical': return <Stethoscope className="w-3 h-3" />;
      case 'permit': return <FileText className="w-3 h-3" />;
      case 'other': return <HelpCircle className="w-3 h-3" />;
      default: return <CalendarIcon className="w-3 h-3" />;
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

  const getTypeBgClass = (type: string, status: string) => {
    const isPending = status === 'pending';
    switch (type) {
      case 'vacation': return isPending ? 'bg-primary/40' : 'bg-primary';
      case 'remote': return isPending ? 'bg-cyan-500/40' : 'bg-cyan-500';
      case 'medical': return isPending ? 'bg-orange-500/40' : 'bg-orange-500';
      case 'permit': return isPending ? 'bg-blue-500/40' : 'bg-blue-500';
      case 'other': return isPending ? 'bg-purple-500/40' : 'bg-purple-500';
      default: return isPending ? 'bg-muted/40' : 'bg-muted';
    }
  };

  const getTypeBorderClass = (type: string) => {
    switch (type) {
      case 'vacation': return 'border-primary';
      case 'remote': return 'border-cyan-500';
      case 'medical': return 'border-orange-500';
      case 'permit': return 'border-blue-500';
      case 'other': return 'border-purple-500';
      default: return 'border-muted';
    }
  };

  // Group days into weeks for header
  const weeks = useMemo(() => {
    const result: Date[][] = [];
    let currentWeek: Date[] = [];
    
    daysInMonth.forEach((day, index) => {
      currentWeek.push(day);
      // If it's Sunday or last day of month, push the week
      if (getDay(day) === 0 || index === daysInMonth.length - 1) {
        result.push(currentWeek);
        currentWeek = [];
      }
    });
    
    return result;
  }, [daysInMonth]);

  return (
    <NeonCard className="overflow-hidden">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
          <CalendarIcon className="w-5 h-5 text-primary" />
        </div>
        <h2 className="text-xl font-display font-bold text-foreground">
          Calendario de Ausencias del Equipo
        </h2>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between mb-6">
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
          <div className="w-5 h-5 rounded-full border-2 border-primary bg-transparent" />
          <span className="text-muted-foreground">Pendiente</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded bg-destructive/20" />
          <span className="text-muted-foreground">Festivo</span>
        </div>
      </div>

      {/* Timeline Grid */}
      <ScrollArea className="w-full">
        <div className="min-w-[800px]">
          {/* Header with days */}
          <div className="flex border-b border-border">
            {/* Employee name column */}
            <div className="w-32 flex-shrink-0 p-2 font-semibold text-muted-foreground bg-secondary/50 border-r border-border">
              Empleado
            </div>
            
            {/* Days columns */}
            <div className="flex-1 flex">
              {daysInMonth.map((day) => {
                const dayOfWeek = getDay(day);
                const isWeekendDay = isWeekend(day);
                const isHolidayDay = isHoliday(day);
                
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "flex-1 min-w-[40px] p-1 text-center border-r border-border/50 last:border-r-0",
                      isWeekendDay && "bg-muted/30",
                      isHolidayDay && "bg-destructive/10"
                    )}
                  >
                    <div className="text-[10px] text-muted-foreground uppercase">
                      {DAY_LABELS[dayOfWeek]}
                    </div>
                    <div className={cn(
                      "text-sm font-medium",
                      isHolidayDay ? "text-destructive" : "text-foreground"
                    )}>
                      {format(day, 'd')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Employee rows */}
          <TooltipProvider>
            {employees.map((emp) => (
              <div key={emp.id} className="flex border-b border-border/50 last:border-b-0 hover:bg-secondary/20 transition-colors">
                {/* Employee name */}
                <div className="w-32 flex-shrink-0 p-2 font-medium text-foreground bg-secondary/30 border-r border-border flex items-center">
                  <span className="truncate">{emp.name}</span>
                </div>
                
                {/* Days cells */}
                <div className="flex-1 flex">
                  {daysInMonth.map((day) => {
                    const absence = getAbsenceForEmployeeOnDate(emp.id, day);
                    const isWeekendDay = isWeekend(day);
                    const isHolidayDay = isHoliday(day);
                    const isPending = absence?.status === 'pending';
                    
                    return (
                      <div
                        key={day.toISOString()}
                        className={cn(
                          "flex-1 min-w-[40px] h-12 flex items-center justify-center border-r border-border/30 last:border-r-0",
                          isWeekendDay && "bg-muted/20",
                          isHolidayDay && "bg-destructive/10"
                        )}
                      >
                        {absence ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div
                                className={cn(
                                  "w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all hover:scale-110",
                                  isPending 
                                    ? `border-2 ${getTypeBorderClass(absence.type)} bg-transparent` 
                                    : getTypeBgClass(absence.type, absence.status),
                                  isPending && "animate-pulse"
                                )}
                              >
                                <span className={cn(
                                  isPending ? getTypeBorderClass(absence.type).replace('border-', 'text-') : "text-primary-foreground"
                                )}>
                                  {getTypeIcon(absence.type)}
                                </span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent 
                              side="top" 
                              className="bg-card border-border max-w-xs"
                            >
                              <div className="space-y-1">
                                <p className="font-semibold">{getTypeLabel(absence.type)}</p>
                                <p className="text-sm text-muted-foreground">
                                  {format(parseISO(absence.start_date), 'd MMM', { locale: es })} - {format(parseISO(absence.end_date), 'd MMM', { locale: es })}
                                </p>
                                {absence.type === 'medical' && absence.start_time && (
                                  <p className="text-sm text-muted-foreground">
                                    {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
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
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </TooltipProvider>

          {employees.length === 0 && (
            <div className="p-8 text-center text-muted-foreground">
              No hay empleados registrados
            </div>
          )}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </NeonCard>
  );
}
