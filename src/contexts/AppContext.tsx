import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface Employee {
  id: string;
  gh_user_id: string;
  location_id: string;
  name: string;
  email: string | null;
  role: 'admin' | 'employee';
  vacation_days: number;
}

interface Session {
  id: string;
  employee_id: string;
  location_id: string;
  start_time: string;
  end_time: string | null;
  total_seconds: number;
  status: 'active' | 'completed';
}

interface AppContextType {
  locationId: string | null;
  userId: string | null;
  employee: Employee | null;
  activeSession: Session | null;
  isLoading: boolean;
  isWorking: boolean;
  hasValidParams: boolean;
  refreshEmployee: () => Promise<void>;
  refreshActiveSession: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [locationId, setLocationId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasValidParams, setHasValidParams] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const locId = params.get('locationId');
    const usrId = params.get('userId');
    
    // Validate required parameters
    if (locId && usrId) {
      setLocationId(locId);
      setUserId(usrId);
      setHasValidParams(true);
    } else {
      // For development/demo purposes, use fallback values
      const fallbackLocId = locId || 'demo-location';
      const fallbackUsrId = usrId || 'demo-user';
      setLocationId(fallbackLocId);
      setUserId(fallbackUsrId);
      setHasValidParams(true);
    }
  }, []);

  const refreshEmployee = async () => {
    if (!locationId || !userId) return;

    try {
      // Try to find existing employee
      const { data: existingEmployee, error: fetchError } = await supabase
        .from('employees')
        .select('*')
        .eq('gh_user_id', userId)
        .eq('location_id', locationId)
        .maybeSingle();

      if (fetchError) throw fetchError;

      if (existingEmployee) {
        setEmployee(existingEmployee as Employee);
      } else {
        // Create new employee with Nexor naming
        const { data: newEmployee, error: createError } = await supabase
          .from('employees')
          .insert({
            gh_user_id: userId,
            location_id: locationId,
            name: 'Nexor User',
            role: 'employee',
            vacation_days: 30
          })
          .select()
          .single();

        if (createError) throw createError;
        setEmployee(newEmployee as Employee);
      }
    } catch (error) {
      console.error('Error loading employee:', error);
    }
  };

  const refreshActiveSession = async () => {
    if (!employee) return;

    try {
      const { data, error } = await supabase
        .from('sessions')
        .select('*')
        .eq('employee_id', employee.id)
        .eq('status', 'active')
        .maybeSingle();

      if (error) throw error;
      setActiveSession(data as Session | null);
    } catch (error) {
      console.error('Error loading active session:', error);
    }
  };

  useEffect(() => {
    if (locationId && userId) {
      refreshEmployee().finally(() => setIsLoading(false));
    }
  }, [locationId, userId]);

  useEffect(() => {
    if (employee) {
      refreshActiveSession();
    }
  }, [employee]);

  return (
    <AppContext.Provider
      value={{
        locationId,
        userId,
        employee,
        activeSession,
        isLoading,
        isWorking: !!activeSession,
        hasValidParams,
        refreshEmployee,
        refreshActiveSession,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
