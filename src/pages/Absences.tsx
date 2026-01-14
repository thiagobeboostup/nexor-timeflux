import { useState, useEffect, useRef } from 'react';
import { Plus, Calendar as CalendarIcon, Clock, Check, X, AlertCircle, Home, Stethoscope, Umbrella, HelpCircle, Ban, Upload, FileText, Trash2, Download } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { NeonCard } from '@/components/ui/NeonCard';
import { NeonButton } from '@/components/ui/NeonButton';
import { NeonBadge } from '@/components/ui/NeonBadge';
import { AbsenceCalendar } from '@/components/AbsenceCalendar';
import { calculateDaysBetween, formatDate } from '@/lib/dateUtils';
import { playNotificationSound } from '@/lib/notificationSound';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
type AbsenceType = 'vacation' | 'remote' | 'medical' | 'other';
interface Absence {
  id: string;
  type: AbsenceType;
  start_date: string;
  end_date: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  created_at: string;
  employee_id: string;
  start_time: string | null;
  end_time: string | null;
  hours_absent: number | null;
  medical_certificate_url: string | null;
  employee?: {
    name: string;
    email: string | null;
  };
}

// Festivos 2025
const HOLIDAYS = [
  { month: 1, day: 1, name: 'Festivo Nacional' },
  { month: 1, day: 6, name: 'Festivo Nacional' },
  { month: 1, day: 29, name: 'San Valero (Zaragoza)' },
  { month: 1, day: 30, name: 'San Publicito' },
  { month: 3, day: 5, name: 'Cincomarzada (Zaragoza)' },
  { month: 4, day: 2, name: 'Jueves Santo' },
  { month: 4, day: 3, name: 'Viernes Santo' },
  { month: 4, day: 23, name: 'San Jorge (Aragón y Cataluña)' },
  { month: 5, day: 1, name: 'Festivo Nacional - Fiesta del trabajador' },
  { month: 8, day: 15, name: 'Festivo Nacional - Asunción de la Virgen' },
  { month: 10, day: 12, name: 'Festivo Nacional - Día de la Hispanidad' },
  { month: 11, day: 2, name: 'Festivo Nacional - Día de todos los Santos' },
  { month: 12, day: 7, name: 'Festivo Nacional - Día de la Constitución' },
  { month: 12, day: 8, name: 'Festivo Nacional - Inmaculada Concepción' },
  { month: 12, day: 24, name: 'Festivo' },
  { month: 12, day: 25, name: 'Festivo Nacional - Navidad' },
  { month: 12, day: 31, name: 'Festivo' },
];

// Locations exempt from vacation rules (different companies with different holidays/rules)
const EXEMPT_LOCATIONS = ['M12FurJM7uhwrY1h554s'];

const isHoliday = (date: Date, exemptLocation: boolean = false) => {
  if (exemptLocation) return false;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return HOLIDAYS.some(h => h.month === month && h.day === day);
};

const getHolidayName = (date: Date, exemptLocation: boolean = false): string | null => {
  if (exemptLocation) return null;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const holiday = HOLIDAYS.find(h => h.month === month && h.day === day);
  return holiday ? holiday.name : null;
};

// Calculate working days excluding weekends and holidays
const calculateWorkingDays = (startDate: string, endDate: string, exemptLocation: boolean = false): number => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  let count = 0;
  const current = new Date(start);
  while (current <= end) {
    const dayOfWeek = current.getDay();
    // Skip weekends (0 = Sunday, 6 = Saturday) and holidays (unless exempt location)
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && !isHoliday(current, exemptLocation)) {
      count++;
    }
    current.setDate(current.getDate() + 1);
  }
  return count;
};
export default function Absences() {
  const {
    employee,
    locationId
  } = useApp();
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [allLocationAbsences, setAllLocationAbsences] = useState<Absence[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    type: 'vacation' as AbsenceType,
    start_date: '',
    end_date: '',
    reason: '',
    start_time: '',
    hours_absent: ''
  });
  const [dateError, setDateError] = useState('');
  const [vacationError, setVacationError] = useState('');
  const [medicalCertificate, setMedicalCertificate] = useState<File | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const [editingAbsence, setEditingAbsence] = useState<Absence | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editMedicalCertificate, setEditMedicalCertificate] = useState<File | null>(null);
  const [isEditUploading, setIsEditUploading] = useState(false);
  const isAdmin = employee?.role === 'admin';

  // Calculate remaining vacation days (22 - approved vacation days)
  const approvedVacationDays = absences.filter(a => a.type === 'vacation' && a.status === 'approved').reduce((sum, a) => sum + a.days, 0);
  const remainingVacationDays = 22 - approvedVacationDays;
  const stats = {
    pending: absences.filter(a => a.status === 'pending').length,
    approved: absences.filter(a => a.status === 'approved').length,
    rejected: absences.filter(a => a.status === 'rejected').length
  };
  useEffect(() => {
    if (employee) fetchAbsences();
  }, [employee]);

  // Real-time subscription for absences (especially for admins)
  useEffect(() => {
    if (!employee || !locationId) return;
    const channel = supabase.channel('absences-realtime').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'absences',
      filter: `location_id=eq.${locationId}`
    }, payload => {
      console.log('Realtime absence update:', payload);

      // Show toast notification for admins on new requests
      if (isAdmin && payload.eventType === 'INSERT') {
        playNotificationSound();
        toast({
          title: "Nueva solicitud de ausencia",
          description: "Se ha recibido una nueva solicitud"
        });
      }

      // Notify employee when their request is approved
      if (payload.eventType === 'UPDATE') {
        const newRecord = payload.new as any;
        if (newRecord.employee_id === employee.id && newRecord.status === 'approved') {
          playNotificationSound();
          toast({
            title: "¡Solicitud aprobada!",
            description: "Tu solicitud de ausencia ha sido aprobada"
          });
        }
      }

      // Refresh the absences list
      fetchAbsences();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [employee, locationId, isAdmin]);
  const fetchAbsences = async () => {
    if (!employee || !locationId) return;

    // Fetch user's absences
    const {
      data: userAbsences
    } = await supabase.from('absences').select('*').eq('employee_id', employee.id).order('created_at', {
      ascending: false
    });
    setAbsences(userAbsences as Absence[] || []);

    // Fetch ALL location absences with employee info for everyone (not just admins)
    const {
      data: locationAbsences
    } = await supabase.from('absences').select(`
        *,
        employee:employees!absences_employee_id_fkey (
          name,
          email
        )
      `).eq('location_id', locationId).order('created_at', {
      ascending: false
    });
    setAllLocationAbsences(locationAbsences as Absence[] || []);
  };
  const validateDates = (start: string, end: string) => {
    if (!start || !end) return true;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (startDate < today) {
      setDateError('La fecha de inicio no puede ser anterior a hoy');
      return false;
    }
    if (endDate < startDate) {
      setDateError('La fecha de fin no puede ser anterior a la de inicio');
      return false;
    }
    setDateError('');
    return true;
  };
  // Check if current location is exempt from vacation rules
  const isExemptLocation = locationId ? EXEMPT_LOCATIONS.includes(locationId) : false;

  const validateVacationRules = (start: string, end: string, days: number): string | null => {
    if (formData.type !== 'vacation') return null;
    
    // Skip all vacation rules for exempt locations
    if (isExemptLocation) return null;
    
    const startDate = new Date(start);
    const endDate = new Date(end);
    const startMonth = startDate.getMonth() + 1;
    const endMonth = endDate.getMonth() + 1;
    const startYear = startDate.getFullYear();
    const endYear = endDate.getFullYear();

    // Get all approved vacation absences for this employee
    const approvedVacations = absences.filter(a => a.type === 'vacation' && a.status === 'approved');

    // Rule 1: Max 13 days between January-June
    const janJunVacations = approvedVacations.filter(a => {
      const aStart = new Date(a.start_date);
      const aMonth = aStart.getMonth() + 1;
      return aMonth >= 1 && aMonth <= 6;
    });
    const janJunDays = janJunVacations.reduce((sum, a) => sum + a.days, 0);
    if (startMonth >= 1 && startMonth <= 6) {
      const newTotal = janJunDays + days;
      if (newTotal > 13) {
        return `No puedes coger más de 13 días entre enero y junio. Ya tienes ${janJunDays} días aprobados.`;
      }
    }

    // Rule 2: Max 13 days between September-December
    const sepDecVacations = approvedVacations.filter(a => {
      const aStart = new Date(a.start_date);
      const aMonth = aStart.getMonth() + 1;
      return aMonth >= 9 && aMonth <= 12;
    });
    const sepDecDays = sepDecVacations.reduce((sum, a) => sum + a.days, 0);
    if (startMonth >= 9 && startMonth <= 12) {
      const newTotal = sepDecDays + days;
      if (newTotal > 13) {
        return `No puedes coger más de 13 días entre septiembre y diciembre. Ya tienes ${sepDecDays} días aprobados.`;
      }
    }

    // Rule 3: Max 22 days between Jan 1 of current year and Jan 15 of next year
    const currentYear = new Date().getFullYear();
    const periodStart = new Date(currentYear, 0, 1);
    const periodEnd = new Date(currentYear + 1, 0, 15);
    const periodVacations = approvedVacations.filter(a => {
      const aStart = new Date(a.start_date);
      return aStart >= periodStart && aStart <= periodEnd;
    });
    const periodDays = periodVacations.reduce((sum, a) => sum + a.days, 0);
    if (startDate >= periodStart && startDate <= periodEnd) {
      const newTotal = periodDays + days;
      if (newTotal > 22) {
        return `No puedes coger más de 22 días entre el 1 de enero de ${currentYear} y el 15 de enero de ${currentYear + 1}. Ya tienes ${periodDays} días aprobados.`;
      }
    }
    return null;
  };
  const calculateEndTime = (startTime: string, hours: string): string => {
    if (!startTime || !hours) return '';
    const [h, m] = startTime.split(':').map(Number);
    const hoursNum = parseFloat(hours);
    const totalMinutes = h * 60 + m + hoursNum * 60;
    const endH = Math.floor(totalMinutes / 60) % 24;
    const endM = Math.round(totalMinutes % 60);
    return `${endH.toString().padStart(2, '0')}:${endM.toString().padStart(2, '0')}`;
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !locationId) return;
    if (!validateDates(formData.start_date, formData.end_date)) return;

    // Validate reason is required for "other" type
    if (formData.type === 'other' && !formData.reason.trim()) {
      toast({
        title: "Error",
        description: "El motivo es obligatorio para el tipo 'Otro'",
        variant: "destructive"
      });
      return;
    }
    const days = calculateWorkingDays(formData.start_date, formData.end_date, isExemptLocation);

    // Validate vacation rules
    const vacationError = validateVacationRules(formData.start_date, formData.end_date, days);
    if (vacationError) {
      setVacationError(vacationError);
      toast({
        title: "Error",
        description: vacationError,
        variant: "destructive"
      });
      return;
    }
    setIsLoading(true);
    try {
      const insertData: any = {
        employee_id: employee.id,
        location_id: locationId,
        type: formData.type,
        start_date: formData.start_date,
        end_date: formData.end_date,
        days,
        reason: formData.reason || null,
        status: 'pending'
      };

      // Add medical-specific fields
      if (formData.type === 'medical') {
        insertData.start_time = formData.start_time || null;
        insertData.hours_absent = formData.hours_absent ? parseFloat(formData.hours_absent) : null;
        insertData.end_time = formData.start_time && formData.hours_absent ? calculateEndTime(formData.start_time, formData.hours_absent) : null;
      }

      // Upload medical certificate if provided
      let medicalCertificateUrl: string | null = null;
      if (formData.type === 'medical' && medicalCertificate) {
        setIsUploadingFile(true);
        const fileExt = medicalCertificate.name.split('.').pop();
        const fileName = `${employee.id}/${Date.now()}.${fileExt}`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('medical-certificates')
          .upload(fileName, medicalCertificate, {
            cacheControl: '3600',
            upsert: false
          });

        if (uploadError) {
          console.error('Error uploading file:', uploadError);
          toast({
            title: "Error al subir archivo",
            description: "No se pudo subir el justificante médico",
            variant: "destructive"
          });
        } else {
          // Store just the file path, not the public URL
          medicalCertificateUrl = fileName;
        }
        setIsUploadingFile(false);
      }

      // Add medical certificate URL to insert data
      if (medicalCertificateUrl) {
        insertData.medical_certificate_url = medicalCertificateUrl;
      }

      const {
        data: insertedData,
        error
      } = await supabase.from('absences').insert(insertData).select().single();
      if (error) throw error;

      // Send webhook notification (non-blocking)
      try {
        // Use DB-returned values to ensure we send exactly what was stored
        const webhookData = {
          id: insertedData.id,
          tipo: getTypeLabel((insertedData.type ?? formData.type) as AbsenceType),
          tipo_raw: insertedData.type ?? formData.type,
          fecha_inicio: insertedData.start_date,
          fecha_fin: insertedData.end_date,
          dias_laborables: insertedData.days,
          motivo: insertedData.reason ?? null,
          estado: insertedData.status ?? 'pending',
          empleado: {
            id: employee.id,
            nombre: employee.name,
            email: employee.email,
          },
          location_id: locationId,
          creado_en: insertedData.created_at ?? new Date().toISOString(),

          // Medical fields (null for other types)
          hora_inicio: insertedData.start_time ?? null,
          hora_fin: insertedData.end_time ?? null,
          horas_ausencia: insertedData.hours_absent ?? null,
          justificante_medico_url: insertedData.medical_certificate_url ?? null,

          // Full row for "todos los detalles"
          ausencia_raw: insertedData,
        };

        const { data, error: fnError } = await supabase.functions.invoke('send-absence-notification', {
          body: webhookData,
        });

        if (fnError) {
          console.error('Webhook function error:', fnError);
        } else if (data?.success === false) {
          console.error('Webhook proxy responded with failure:', data);
        }
      } catch (webhookError) {
        console.error('Error sending webhook notification:', webhookError);
        // Don't fail the request if webhook fails
      }

      toast({
        title: "Solicitud enviada",
        description: "Tu solicitud de ausencia ha sido registrada"
      });
      setIsDialogOpen(false);
      setFormData({
        type: 'vacation',
        start_date: '',
        end_date: '',
        reason: '',
        start_time: '',
        hours_absent: ''
      });
      setVacationError('');
      setMedicalCertificate(null);
      fetchAbsences();
    } catch (error) {
      console.error('Error creating absence:', error);
      toast({
        title: "Error",
        description: "No se pudo crear la solicitud",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };
  const handleApprove = async (absenceId: string) => {
    try {
      const {
        error
      } = await supabase.from('absences').update({
        status: 'approved'
      }).eq('id', absenceId);
      if (error) throw error;
      toast({
        title: "Solicitud aprobada"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error approving absence:', error);
      toast({
        title: "Error",
        description: "No se pudo aprobar",
        variant: "destructive"
      });
    }
  };
  const handleReject = async (absenceId: string) => {
    try {
      const {
        error
      } = await supabase.from('absences').update({
        status: 'rejected'
      }).eq('id', absenceId);
      if (error) throw error;
      toast({
        title: "Solicitud rechazada"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error rejecting absence:', error);
      toast({
        title: "Error",
        description: "No se pudo rechazar",
        variant: "destructive"
      });
    }
  };

  const handleCancel = async (absenceId: string) => {
    try {
      const { error } = await supabase
        .from('absences')
        .delete()
        .eq('id', absenceId);
      
      if (error) throw error;
      
      toast({
        title: "Ausencia cancelada",
        description: "La ausencia ha sido cancelada correctamente"
      });
      fetchAbsences();
    } catch (error) {
      console.error('Error cancelling absence:', error);
      toast({
        title: "Error",
        description: "No se pudo cancelar la ausencia",
        variant: "destructive"
      });
    }
  };

  const handleDownloadCertificate = async (filePath: string) => {
    try {
      // Extract just the path if it's a full URL
      let path = filePath;
      if (filePath.includes('/storage/v1/object/public/medical-certificates/')) {
        path = filePath.split('/storage/v1/object/public/medical-certificates/')[1];
      }
      
      const { data, error } = await supabase.storage
        .from('medical-certificates')
        .createSignedUrl(path, 60); // URL valid for 60 seconds
      
      if (error) throw error;
      
      // Create a temporary link to force download
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.download = path.split('/').pop() || 'justificante';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Error downloading certificate:', error);
      toast({
        title: "Error",
        description: "No se pudo descargar el justificante",
        variant: "destructive"
      });
    }
  };

  const handleEditMedicalCertificate = (absence: Absence) => {
    setEditingAbsence(absence);
    setEditMedicalCertificate(null);
    setIsEditDialogOpen(true);
  };

  const handleSaveMedicalCertificate = async () => {
    if (!editingAbsence || !editMedicalCertificate || !employee) return;
    
    setIsEditUploading(true);
    try {
      const fileExt = editMedicalCertificate.name.split('.').pop();
      const fileName = `${employee.id}/${Date.now()}.${fileExt}`;
      
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('medical-certificates')
        .upload(fileName, editMedicalCertificate, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        console.error('Error uploading file:', uploadError);
        toast({
          title: "Error al subir archivo",
          description: "No se pudo subir el justificante médico",
          variant: "destructive"
        });
        return;
      }

      // Store just the file path, not the public URL
      const { error: updateError } = await supabase
        .from('absences')
        .update({ medical_certificate_url: fileName })
        .eq('id', editingAbsence.id);

      if (updateError) throw updateError;

      toast({
        title: "Justificante subido",
        description: "El justificante médico se ha guardado correctamente"
      });
      
      setIsEditDialogOpen(false);
      setEditingAbsence(null);
      setEditMedicalCertificate(null);
      fetchAbsences();
    } catch (error) {
      console.error('Error saving medical certificate:', error);
      toast({
        title: "Error",
        description: "No se pudo guardar el justificante",
        variant: "destructive"
      });
    } finally {
      setIsEditUploading(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'vacation':
        return <Umbrella className="w-4 h-4" />;
      case 'remote':
        return <Home className="w-4 h-4" />;
      case 'medical':
        return <Stethoscope className="w-4 h-4" />;
      case 'other':
        return <HelpCircle className="w-4 h-4" />;
      default:
        return <CalendarIcon className="w-4 h-4" />;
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
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'vacation':
        return 'text-primary';
      case 'remote':
        return 'text-cyan-400';
      case 'medical':
        return 'text-orange-400';
      case 'other':
        return 'text-purple-400';
      default:
        return 'text-muted-foreground';
    }
  };
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="w-4 h-4" />;
      case 'approved':
        return <Check className="w-4 h-4" />;
      case 'rejected':
        return <X className="w-4 h-4" />;
      default:
        return null;
    }
  };
  const getStatusVariant = (status: string): 'warning' | 'success' | 'danger' => {
    switch (status) {
      case 'pending':
        return 'warning';
      case 'approved':
        return 'success';
      case 'rejected':
        return 'danger';
      default:
        return 'warning';
    }
  };
  return <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">
            <span className="neon-text">Ausencias</span>
          </h1>
          <p className="text-muted-foreground mt-1">
            Gestiona tus solicitudes de vacaciones y permisos
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <NeonButton icon={<Plus className="w-5 h-5" />}>
              Nueva Solicitud
            </NeonButton>
          </DialogTrigger>
          <DialogContent className="bg-card border-border max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-display text-xl neon-text">
                Nueva Solicitud de Ausencia
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="type">Tipo de ausencia</Label>
                <Select value={formData.type} onValueChange={(value: AbsenceType) => {
                setFormData(prev => ({
                  ...prev,
                  type: value
                }));
                setVacationError('');
              }}>
                  <SelectTrigger className="bg-secondary border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    <SelectItem value="vacation">
                      <div className="flex items-center gap-2">
                        <Umbrella className="w-4 h-4 text-primary" />
                        Vacaciones
                      </div>
                    </SelectItem>
                    <SelectItem value="remote">
                      <div className="flex items-center gap-2">
                        <Home className="w-4 h-4 text-cyan-400" />
                        Teletrabajo
                      </div>
                    </SelectItem>
                    <SelectItem value="medical">
                      <div className="flex items-center gap-2">
                        <Stethoscope className="w-4 h-4 text-orange-400" />
                        Ausencia por médico
                      </div>
                    </SelectItem>
                    <SelectItem value="other">
                      <div className="flex items-center gap-2">
                        <HelpCircle className="w-4 h-4 text-purple-400" />
                        Otro
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                  <Label>{formData.type === 'medical' ? 'Fecha' : 'Fecha inicio'}</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal bg-secondary border-border hover:bg-secondary/80",
                          !formData.start_date && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.start_date 
                          ? format(new Date(formData.start_date), "d 'de' MMMM, yyyy", { locale: es })
                          : "Seleccionar fecha"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 bg-card border-border" align="start">
                      <TooltipProvider delayDuration={100}>
                        <Calendar
                          mode="single"
                          selected={formData.start_date ? new Date(formData.start_date) : undefined}
                          onSelect={(date) => {
                            if (date) {
                              const dateStr = format(date, 'yyyy-MM-dd');
                              // For medical absences, set both start and end date to the same value
                              if (formData.type === 'medical') {
                                setFormData(prev => ({ ...prev, start_date: dateStr, end_date: dateStr }));
                              } else {
                                setFormData(prev => ({ ...prev, start_date: dateStr }));
                                validateDates(dateStr, formData.end_date);
                              }
                              setVacationError('');
                            }
                          }}
                          disabled={(date) => {
                            const today = new Date();
                            today.setHours(0, 0, 0, 0);
                            return date < today || isHoliday(date, isExemptLocation);
                          }}
                          modifiers={{
                            holiday: (date) => isHoliday(date, isExemptLocation)
                          }}
                          modifiersClassNames={{
                            holiday: "bg-destructive/20 text-destructive line-through"
                          }}
                          components={{
                            DayContent: ({ date }: any) => {
                              const holidayName = getHolidayName(date, isExemptLocation);
                              return (
                                <span
                                  className="inline-flex w-full items-center justify-center"
                                  title={holidayName || undefined}
                                >
                                  {date.getDate()}
                                </span>
                              );
                            },
                          }}
                          initialFocus
                        />
                      </TooltipProvider>
                    </PopoverContent>
                  </Popover>
                </div>
              {formData.type !== 'medical' && (
                <div className="space-y-2">
                  <Label>Fecha fin</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal bg-secondary border-border hover:bg-secondary/80",
                          !formData.end_date && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {formData.end_date 
                          ? format(new Date(formData.end_date), "d 'de' MMMM, yyyy", { locale: es })
                          : "Seleccionar fecha"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 bg-card border-border" align="start">
                      <TooltipProvider delayDuration={100}>
                        <Calendar
                          mode="single"
                          selected={formData.end_date ? new Date(formData.end_date) : undefined}
                          onSelect={(date) => {
                            if (date) {
                              const dateStr = format(date, 'yyyy-MM-dd');
                              setFormData(prev => ({ ...prev, end_date: dateStr }));
                              validateDates(formData.start_date, dateStr);
                              setVacationError('');
                            }
                          }}
                          disabled={(date) => {
                            const today = new Date();
                            today.setHours(0, 0, 0, 0);
                            const startDate = formData.start_date ? new Date(formData.start_date) : today;
                            startDate.setHours(0, 0, 0, 0);
                            const compareDate = new Date(date);
                            compareDate.setHours(0, 0, 0, 0);
                            return compareDate < startDate || isHoliday(date, isExemptLocation);
                          }}
                          modifiers={{
                            holiday: (date) => isHoliday(date, isExemptLocation)
                          }}
                          modifiersClassNames={{
                            holiday: "bg-destructive/20 text-destructive line-through"
                          }}
                          components={{
                            DayContent: ({ date }: any) => {
                              const holidayName = getHolidayName(date, isExemptLocation);
                              return (
                                <span
                                  className="inline-flex w-full items-center justify-center"
                                  title={holidayName || undefined}
                                >
                                  {date.getDate()}
                                </span>
                              );
                            },
                          }}
                          initialFocus
                        />
                      </TooltipProvider>
                    </PopoverContent>
                  </Popover>
                </div>
              )}
              </div>

              {(dateError || vacationError) && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 mt-2">
                  {dateError && <p className="text-destructive text-sm font-medium">{dateError}</p>}
                  {vacationError && <p className="text-destructive text-sm font-medium">{vacationError}</p>}
                </div>
              )}

              {formData.start_date && formData.end_date && !dateError && formData.type !== 'medical' && <p className="text-sm text-muted-foreground">
                  Total: <span className="neon-text font-bold">{calculateWorkingDays(formData.start_date, formData.end_date, isExemptLocation)} días laborables</span>
                </p>}

              {/* Medical-specific fields */}
              {formData.type === 'medical' && <div className="space-y-4 p-4 rounded-lg bg-orange-400/10 border border-orange-400/30">
                  <p className="text-sm text-orange-400 font-medium">Información de ausencia médica</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="start_time">Hora de inicio</Label>
                      <Input id="start_time" type="time" value={formData.start_time} onChange={e => setFormData(prev => ({
                    ...prev,
                    start_time: e.target.value
                  }))} className="bg-secondary border-border" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="hours_absent">Horas de ausencia</Label>
                      <Input id="hours_absent" type="number" step="0.5" min="0.5" max="8" value={formData.hours_absent} onChange={e => setFormData(prev => ({
                    ...prev,
                    hours_absent: e.target.value
                  }))} placeholder="Ej: 2.5" className="bg-secondary border-border" />
                    </div>
                  </div>
                  {formData.start_time && formData.hours_absent && <p className="text-sm text-muted-foreground">
                      Hora estimada de fin: <span className="text-orange-400 font-bold">
                        {calculateEndTime(formData.start_time, formData.hours_absent)}
                      </span>
                    </p>}

                  {/* Medical Certificate Upload */}
                  <div className="space-y-2 pt-2 border-t border-orange-400/20">
                    <Label className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-orange-400" />
                      Justificante médico (opcional)
                    </Label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          // Validate file size (max 5MB)
                          if (file.size > 5 * 1024 * 1024) {
                            toast({
                              title: "Archivo demasiado grande",
                              description: "El archivo no puede superar los 5MB",
                              variant: "destructive"
                            });
                            return;
                          }
                          setMedicalCertificate(file);
                        }
                      }}
                    />
                    {!medicalCertificate ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full border-dashed border-orange-400/50 hover:bg-orange-400/10 text-orange-400"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="w-4 h-4 mr-2" />
                        Subir justificante
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50 border border-orange-400/30">
                        <FileText className="w-5 h-5 text-orange-400 flex-shrink-0" />
                        <span className="text-sm truncate flex-1">{medicalCertificate.name}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => {
                            setMedicalCertificate(null);
                            if (fileInputRef.current) {
                              fileInputRef.current.value = '';
                            }
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Formatos: PDF, JPG, PNG, DOC. Máx 5MB
                    </p>
                  </div>
                </div>}

              <div className="space-y-2">
                <Label htmlFor="reason">
                  Motivo {formData.type === 'other' ? <span className="text-destructive">*</span> : '(opcional)'}
                </Label>
                <Textarea id="reason" value={formData.reason} onChange={e => setFormData(prev => ({
                ...prev,
                reason: e.target.value
              }))} placeholder={formData.type === 'other' ? "Describe el motivo de tu solicitud (obligatorio)..." : "Describe el motivo de tu solicitud..."} className="bg-secondary border-border min-h-[100px]" required={formData.type === 'other'} />
              </div>

              {/* Vacation rules info */}
              {formData.type === 'vacation'}

              <div className="flex justify-end gap-3 pt-4">
                <NeonButton type="button" variant="outline" onClick={() => {
                  setIsDialogOpen(false);
                  setMedicalCertificate(null);
                }}>
                  Cancelar
                </NeonButton>
                <NeonButton type="submit" isLoading={isLoading || isUploadingFile}>
                  {isUploadingFile ? 'Subiendo archivo...' : 'Enviar Solicitud'}
                  Enviar Solicitud
                </NeonButton>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Umbrella className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Vacaciones disponibles</p>
            <p className="text-2xl font-display font-bold neon-text">{remainingVacationDays} días</p>
          </div>
        </NeonCard>

        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
            <Clock className="w-6 h-6 text-yellow-500" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Pendientes</p>
            <p className="text-2xl font-display font-bold text-yellow-500">{stats.pending}</p>
          </div>
        </NeonCard>

        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <Check className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Aprobadas</p>
            <p className="text-2xl font-display font-bold neon-text">{stats.approved}</p>
          </div>
        </NeonCard>

        <NeonCard className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-destructive/10 flex items-center justify-center border border-destructive/30">
            <X className="w-6 h-6 text-destructive" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Rechazadas</p>
            <p className="text-2xl font-display font-bold text-destructive">{stats.rejected}</p>
          </div>
        </NeonCard>
      </div>

      {/* Team Calendar - Full Width */}
      <AbsenceCalendar />

      {/* Admin: Manage Requests */}
      {isAdmin && <NeonCard>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/30">
                <AlertCircle className="w-5 h-5 text-yellow-500" />
              </div>
              <h2 className="text-xl font-display font-bold text-foreground">
                Gestión de Solicitudes
              </h2>
            </div>
            
            {/* Status Filter */}
            <Select value={statusFilter} onValueChange={(value: 'all' | 'pending' | 'approved' | 'rejected') => setStatusFilter(value)}>
              <SelectTrigger className="w-[180px] bg-secondary border-border">
                <SelectValue placeholder="Filtrar por estado" />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pending">Pendientes</SelectItem>
                <SelectItem value="approved">Aprobadas</SelectItem>
                <SelectItem value="rejected">Rechazadas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-4">
            {allLocationAbsences.filter(a => statusFilter === 'all' || a.status === statusFilter).map(absence => <div key={absence.id} className={cn("bg-secondary rounded-lg p-4 border", absence.status === 'pending' ? 'border-yellow-500/30' : absence.status === 'approved' ? 'border-primary/30' : 'border-destructive/30')}>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className={cn("", getTypeColor(absence.type))}>
                        {getTypeIcon(absence.type)}
                      </span>
                      <span className="font-medium text-foreground">
                        {absence.employee?.name || 'Empleado'}
                      </span>
                      <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                        {absence.status === 'pending' ? 'Pendiente' : absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                      </NeonBadge>
                    </div>
                    <p className={cn("text-sm", getTypeColor(absence.type))}>
                      {getTypeLabel(absence.type)} - {absence.days} días
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                    </p>
                    {absence.type === 'medical' && absence.start_time && <p className="text-sm text-orange-400">
                        Horario: {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
                      </p>}
                    {absence.reason && <p className="text-sm text-muted-foreground italic mt-2">"{absence.reason}"</p>}
                  </div>
                  {absence.status === 'pending' && <div className="flex gap-2 flex-wrap justify-end">
                      <NeonButton size="sm" onClick={() => handleApprove(absence.id)}>
                        <Check className="w-4 h-4 mr-1" />
                        Aprobar
                      </NeonButton>
                      <NeonButton size="sm" variant="danger" onClick={() => handleReject(absence.id)}>
                        <X className="w-4 h-4 mr-1" />
                        Rechazar
                      </NeonButton>
                    </div>}
                  {absence.status === 'approved' && <div className="flex gap-2 flex-wrap justify-end">
                      <NeonButton size="sm" variant="outline" onClick={() => handleCancel(absence.id)}>
                        <Ban className="w-4 h-4 mr-1" />
                        Cancelar
                      </NeonButton>
                    </div>}
                </div>
              </div>)}

            {allLocationAbsences.filter(a => statusFilter === 'all' || a.status === statusFilter).length === 0 && <div className="text-center py-8 text-muted-foreground">
                <p>No hay solicitudes {statusFilter !== 'all' ? `${statusFilter === 'pending' ? 'pendientes' : statusFilter === 'approved' ? 'aprobadas' : 'rechazadas'}` : ''}</p>
              </div>}
          </div>
        </NeonCard>}

      {/* Team Absences (visible to all) */}
      {!isAdmin && <NeonCard>
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/10 flex items-center justify-center border border-cyan-500/30">
              <AlertCircle className="w-5 h-5 text-cyan-500" />
            </div>
            <h2 className="text-xl font-display font-bold text-foreground">
              Ausencias del Equipo
            </h2>
          </div>

          <div className="space-y-4">
            {allLocationAbsences.filter(a => a.status === 'approved' || a.status === 'pending').map(absence => <div key={absence.id} className={cn("bg-secondary rounded-lg p-4 border", absence.status === 'pending' ? 'border-yellow-500/30' : 'border-primary/30')}>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className={cn("", getTypeColor(absence.type))}>
                        {getTypeIcon(absence.type)}
                      </span>
                      <span className="font-medium text-foreground">
                        {absence.employee?.name || 'Empleado'}
                      </span>
                      <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                        {absence.status === 'pending' ? 'Pendiente' : 'Aprobada'}
                      </NeonBadge>
                    </div>
                    <p className={cn("text-sm", getTypeColor(absence.type))}>
                      {getTypeLabel(absence.type)} - {absence.days} días
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                    </p>
                    {absence.type === 'medical' && absence.start_time && <p className="text-sm text-orange-400">
                        Horario: {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
                      </p>}
                  </div>
                </div>
              </div>)}

            {allLocationAbsences.filter(a => a.status === 'approved' || a.status === 'pending').length === 0 && <div className="text-center py-8 text-muted-foreground">
                <p>No hay ausencias del equipo</p>
              </div>}
          </div>
        </NeonCard>}

      {/* User's Absences List */}
      <NeonCard>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/30">
            <CalendarIcon className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Mis Solicitudes
          </h2>
        </div>

        <div className="space-y-4">
          {absences.map(absence => <div key={absence.id} className={cn("bg-secondary rounded-lg p-4 border", absence.status === 'pending' ? 'border-yellow-500/30' : absence.status === 'approved' ? 'border-primary/30' : 'border-destructive/30')}>
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={cn("", getTypeColor(absence.type))}>
                      {getTypeIcon(absence.type)}
                    </span>
                    <span className={cn("font-medium", getTypeColor(absence.type))}>
                      {getTypeLabel(absence.type)}
                    </span>
                    <NeonBadge variant={getStatusVariant(absence.status)} icon={getStatusIcon(absence.status)}>
                      {absence.status === 'pending' ? 'Pendiente' : absence.status === 'approved' ? 'Aprobada' : 'Rechazada'}
                    </NeonBadge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(absence.start_date)} - {formatDate(absence.end_date)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {absence.days} días
                  </p>
                  {absence.type === 'medical' && absence.start_time && <p className="text-sm text-orange-400">
                      Horario: {absence.start_time} - {absence.end_time || '?'} ({absence.hours_absent}h)
                    </p>}
                  {absence.reason && <p className="text-sm text-muted-foreground italic">"{absence.reason}"</p>}
                  
                  {/* Medical certificate info */}
                  {absence.type === 'medical' && (
                    <div className="flex items-center gap-2 mt-2">
                      {absence.medical_certificate_url ? (
                        <button 
                          onClick={() => handleDownloadCertificate(absence.medical_certificate_url!)}
                          className="flex items-center gap-1 text-sm text-primary hover:underline cursor-pointer bg-transparent border-none"
                        >
                          <Download className="w-4 h-4" />
                          Descargar justificante
                        </button>
                      ) : (
                        <span className="text-sm text-orange-400/70 flex items-center gap-1">
                          <AlertCircle className="w-4 h-4" />
                          Sin justificante
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap justify-end">
                  {/* Edit medical certificate button */}
                  {absence.type === 'medical' && (absence.status === 'pending' || absence.status === 'approved') && (
                    <NeonButton 
                      size="sm" 
                      variant="outline" 
                      onClick={() => handleEditMedicalCertificate(absence)}
                      className="border-orange-400/50 text-orange-400 hover:bg-orange-400/10"
                    >
                      <Upload className="w-4 h-4 mr-1" />
                      {absence.medical_certificate_url ? 'Cambiar' : 'Subir'} justificante
                    </NeonButton>
                  )}
                  {(absence.status === 'pending' || absence.status === 'approved') && (
                    <NeonButton size="sm" variant="outline" onClick={() => handleCancel(absence.id)}>
                      <Ban className="w-4 h-4 mr-1" />
                      Cancelar
                    </NeonButton>
                  )}
                </div>
              </div>
            </div>)}

          {absences.length === 0 && <div className="text-center py-8 text-muted-foreground">
              <CalendarIcon className="w-12 h-12 mx-auto mb-2 opacity-30" />
              <p>No tienes solicitudes de ausencia</p>
            </div>}
        </div>
      </NeonCard>

      {/* Edit Medical Certificate Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-orange-400">
              {editingAbsence?.medical_certificate_url ? 'Cambiar' : 'Subir'} Justificante Médico
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="p-3 rounded-lg bg-orange-400/10 border border-orange-400/30">
              <p className="text-sm text-orange-400">
                Ausencia del {editingAbsence ? formatDate(editingAbsence.start_date) : ''}
              </p>
              {editingAbsence?.medical_certificate_url && (
                <button 
                  onClick={() => handleDownloadCertificate(editingAbsence.medical_certificate_url!)}
                  className="flex items-center gap-1 text-sm text-primary hover:underline mt-2 bg-transparent border-none cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Descargar justificante actual
                </button>
              )}
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-orange-400" />
                Nuevo justificante médico
              </Label>
              <input
                ref={editFileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.size > 5 * 1024 * 1024) {
                      toast({
                        title: "Archivo demasiado grande",
                        description: "El archivo no puede superar los 5MB",
                        variant: "destructive"
                      });
                      return;
                    }
                    setEditMedicalCertificate(file);
                  }
                }}
              />
              {!editMedicalCertificate ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-dashed border-orange-400/50 hover:bg-orange-400/10 text-orange-400"
                  onClick={() => editFileInputRef.current?.click()}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Seleccionar archivo
                </Button>
              ) : (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-secondary/50 border border-orange-400/30">
                  <FileText className="w-5 h-5 text-orange-400 flex-shrink-0" />
                  <span className="text-sm truncate flex-1">{editMedicalCertificate.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => {
                      setEditMedicalCertificate(null);
                      if (editFileInputRef.current) {
                        editFileInputRef.current.value = '';
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Formatos: PDF, JPG, PNG, DOC. Máx 5MB
              </p>
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditDialogOpen(false)}
              >
                Cancelar
              </Button>
              <NeonButton
                onClick={handleSaveMedicalCertificate}
                disabled={!editMedicalCertificate || isEditUploading}
              >
                {isEditUploading ? 'Subiendo...' : 'Guardar justificante'}
              </NeonButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>;
}