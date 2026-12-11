import type { ReactNode } from 'react';
import { AuthProvider } from '../context/AuthContext';
import { ConnectionProvider } from '../context/ConnectionContext';
import { PreferencesProvider } from '../context/PreferencesContext';
import { ToastProvider } from '../context/ToastContext';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <PreferencesProvider>
      <ToastProvider>
        <AuthProvider>
          <ConnectionProvider>{children}</ConnectionProvider>
        </AuthProvider>
      </ToastProvider>
    </PreferencesProvider>
  );
}
