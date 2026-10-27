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
  vacation_entitlements?: Record<string, number>;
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
  accessToken: string | null;
  refreshEmployee: () => Promise<void>;
  refreshActiveSession: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Function to fetch GHL user role
async function fetchGHLUserRole(userId: string, accessToken: string): Promise<{
  role: 'admin' | 'employee';
  name?: string;
  email?: string;
} | null> {
  try {
    const response = await supabase.functions.invoke('get-ghl-user-role', {
      body: { userId, accessToken }
    });

    if (response.error) {
      console.error('Error fetching GHL user role:', response.error);
      return null;
    }

    return response.data;
  } catch (error) {
    console.error('Error calling get-ghl-user-role function:', error);
    return null;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [locationId, setLocationId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasValidParams, setHasValidParams] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const locId = params.get('locationId');
    const usrId = params.get('userId');
    
    // Get OAuth token from URL or sessionStorage
    const urlToken = params.get('access_token') || params.get('oauth_token');
    const storedParams = sessionStorage.getItem('oauth_params');
    let token = urlToken;
    
    if (!token && storedParams) {
      try {
        const parsed = JSON.parse(storedParams);
        token = parsed.access_token || parsed.oauth_token || null;
      } catch (e) {
        console.error('Error parsing stored OAuth params:', e);
      }
    }
    
    if (token) {
      setAccessToken(token);
    }
    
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
      // If we have an access token, fetch role from GHL API
      let ghlData: { role: 'admin' | 'employee'; name?: string; email?: string } | null = null;
      
      if (accessToken && userId !== 'demo-user') {
        ghlData = await fetchGHLUserRole(userId, accessToken);
        console.log('GHL role data:', ghlData);
      }

      // Try to find existing employee
      const { data: existingEmployee, error: fetchError } = await supabase
        .from('employees')
        .select('*')
        .eq('gh_user_id', userId)
        .eq('location_id', locationId)
        .maybeSingle();

      if (fetchError) throw fetchError;

      if (existingEmployee) {
        // Update employee data if we got GHL data
        if (ghlData) {
          const newName = ghlData.name || existingEmployee.name;
          const newEmail = ghlData.email || existingEmployee.email;
          const needsUpdate = 
            ghlData.role !== existingEmployee.role ||
            newName !== existingEmployee.name ||
            newEmail !== existingEmployee.email;

          if (needsUpdate) {
            const { data: updatedEmployee, error: updateError } = await supabase
              .from('employees')
              .update({ 
                role: ghlData.role,
                name: newName,
                email: newEmail
              })
              .eq('id', existingEmployee.id)
              .select()
              .single();

            if (updateError) throw updateError;
            setEmployee(updatedEmployee as Employee);
          } else {
            setEmployee(existingEmployee as Employee);
          }
        } else {
          setEmployee(existingEmployee as Employee);
        }
      } else {
        // Create new employee with GHL data or defaults
        const { data: newEmployee, error: createError } = await supabase
          .from('employees')
          .insert({
            gh_user_id: userId,
            location_id: locationId,
            name: ghlData?.name || 'Nexor User',
            email: ghlData?.email || null,
            role: ghlData?.role || 'employee',
            vacation_days: 22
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
      // Get all active sessions (there should only be one, but handle edge cases)
      const { data, error } = await supabase
        .from('sessions')
        .select('*')
        .eq('employee_id', employee.id)
        .eq('status', 'active')
        .order('start_time', { ascending: false });

      if (error) throw error;

      if (data && data.length > 0) {
        // If there are multiple active sessions, close the older ones
        if (data.length > 1) {
          const sessionsToClose = data.slice(1);
          for (const session of sessionsToClose) {
            await supabase
              .from('sessions')
              .update({
                status: 'completed',
                end_time: session.start_time,
                total_seconds: 0
              })
              .eq('id', session.id);
          }
          console.log(`Closed ${sessionsToClose.length} orphaned sessions`);
        }
        setActiveSession(data[0] as Session);
      } else {
        setActiveSession(null);
      }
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
        accessToken,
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
