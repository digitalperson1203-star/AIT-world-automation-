'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export type UserRole = 'company' | 'engineer' | 'customer';

interface RoleContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeCustomerId: string;
  setActiveCustomerId: (id: string) => void;
  activeEngineerId: string;
  setActiveEngineerId: (id: string) => void;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('company');
  const [activeCustomerId, setActiveCustomerId] = useState<string>('cus-1'); // CUS-000124 (ABC Industries)
  const [activeEngineerId, setActiveEngineerId] = useState<string>('eng-1'); // Raj Kumar

  useEffect(() => {
    const syncRole = () => {
      const saved = localStorage.getItem('ait_user_role');
      setRoleState(saved === 'customer' || saved === 'engineer' ? saved : 'company');
    };
    const frame = requestAnimationFrame(syncRole);
    window.addEventListener('storage', syncRole);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('storage', syncRole);
    };
  }, []);

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    localStorage.setItem('ait_user_role', newRole);
  };

  return (
    <RoleContext.Provider
      value={{
        role,
        setRole,
        activeCustomerId,
        setActiveCustomerId,
        activeEngineerId,
        setActiveEngineerId,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
}
