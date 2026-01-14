import { useContext } from 'react';
import type { User } from 'firebase/auth';
import { AuthContext } from '@/components/providers/auth-provider';

export interface AuthContextType {
  user: User | null;
  loading: boolean;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
