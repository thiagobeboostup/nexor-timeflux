import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { vacationYear } from '@/lib/vacationRules';

export interface VacationBalance {
  employee_id: string;
  year: number;
  total: number;
  used: number;
  remaining: number;
  previous_remaining: number;
}

export function useVacationBalances(locationId: string | null) {
  const [year, setYear] = useState(vacationYear);
  const [balances, setBalances] = useState<Record<string, VacationBalance>>({});
  const refresh = useCallback(async () => {
    if (!locationId) return;
    const { data, error } = await supabase.rpc('vacation_balances', { _location_id: locationId, _year: year });
    if (error) {
      console.error('Unable to load annual vacation balances:', error);
      return;
    }
    setBalances(Object.fromEntries((data || []).map(balance => [balance.employee_id, balance])));
  }, [locationId, year]);

  useEffect(() => {
    const timer = window.setInterval(() => setYear(vacationYear()), 30000);
    const onFocus = () => { setYear(vacationYear()); void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [refresh]);

  useEffect(() => {
    setBalances({});
    void refresh();
    if (!locationId) return;
    const channel = supabase.channel(`vacation-balances-${locationId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absences', filter: `location_id=eq.${locationId}` }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees', filter: `location_id=eq.${locationId}` }, () => void refresh())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [locationId, refresh]);

  return { balances, year, refresh };
}