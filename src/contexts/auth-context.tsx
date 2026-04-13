'use client';
import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { EnterpriseApiClient } from '@/lib/api-client';

interface AuthContextType {
  apiKey: string | null;
  client: EnterpriseApiClient | null;
  login: (key: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  apiKey: null, client: null, login: async () => false, logout: () => {}, isLoading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [client, setClient] = useState<EnterpriseApiClient | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem('pokant_enterprise_api_key');
    if (stored) {
      const c = new EnterpriseApiClient(stored);
      setApiKey(stored);
      setClient(c);
    }
    setIsLoading(false);
  }, []);

  const login = async (key: string): Promise<boolean> => {
    const c = new EnterpriseApiClient(key);
    try {
      const valid = await c.validateKey();
      if (!valid) return false;
    } catch {
      // Backend unreachable — accept the key and let pages handle errors.
      // The workflows page will fall back to demo data automatically.
    }
    localStorage.setItem('pokant_enterprise_api_key', key);
    setApiKey(key);
    setClient(c);
    return true;
  };

  const logout = () => {
    localStorage.removeItem('pokant_enterprise_api_key');
    setApiKey(null);
    setClient(null);
  };

  return (
    <AuthContext.Provider value={{ apiKey, client, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
