import { type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Wordmark } from '../components/ui/Logo';
import { Notice } from '../components/ui/States';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { DATA_MODE } from '../services';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

const ERROR_MESSAGES: Record<string, { title: string; body: string; tone: 'warn' | 'error' }> = {
  cancelled: {
    title: 'Sign-in cancelled',
    body: 'You cancelled Google sign-in. No account changes were made.',
    tone: 'warn',
  },
  not_configured: {
    title: 'Google sign-in is not configured',
    body: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend server to enable Google sign-in.',
    tone: 'error',
  },
  failed: {
    title: 'Google sign-in failed',
    body: 'We could not verify your Google sign-in. Please try again.',
    tone: 'error',
  },
};

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { status, continueInDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/app/dashboard';
  if (status === 'authenticated') return <Navigate to={from} replace />;

  return (
    <div className="relative flex min-h-screen flex-col items-center bg-canvas px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <Link to="/" aria-label="AlgoLab AI home" className="mb-8"><Wordmark /></Link>
      <main className="w-full max-w-sm rounded-lg border border-line bg-surface p-6">
        <h1 className="text-[22px]">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-ink-2">{subtitle}</p>
        {children}
        {DATA_MODE === 'demo' && (
          <div className="mt-6 border-t border-line pt-4">
            <Notice tone="warn" title="Development mode">No authentication service is connected. Demo mode opens the app with synthetic data and no account.</Notice>
            <Button className="mt-3 w-full" onClick={async () => { await continueInDemo(); navigate(from, { replace: true }); }}>Continue in demo mode</Button>
          </div>
        )}
      </main>
      <p className="mt-6 text-xs text-ink-2">
        <Link to="/privacy" className="hover:underline">Privacy Policy</Link> and <Link to="/terms" className="hover:underline">Terms and Conditions</Link>
      </p>
    </div>
  );
}

export function LoginPage() {
  const { error: sessionError } = useAuth();
  const [params] = useSearchParams();
  const oauthError = params.get('error');
  const errInfo = oauthError ? (ERROR_MESSAGES[oauthError] ?? ERROR_MESSAGES.failed) : null;

  const startGoogleLogin = () => {
    window.location.assign(`${BASE_URL}/api/auth/google/start`);
  };

  return (
    <AuthFrame title="Sign in" subtitle="Use your Google account to access AlgoLab AI.">
      <div className="space-y-4">
        {errInfo && <Notice tone={errInfo.tone} title={errInfo.title}>{errInfo.body}</Notice>}
        {!errInfo && DATA_MODE === 'api' && sessionError && (
          <Notice tone="error" title="Could not check session">{sessionError}</Notice>
        )}
        <Button
          type="button"
          variant="primary"
          className="w-full"
          disabled={DATA_MODE === 'demo'}
          icon={<GoogleIcon />}
          onClick={startGoogleLogin}
        >
          Continue with Google
        </Button>
        <p className="text-xs text-ink-2">
          By continuing, you agree to the{' '}
          <Link to="/terms" className="text-brand underline">Terms and Conditions</Link> and have read the{' '}
          <Link to="/privacy" className="text-brand underline">Privacy Policy</Link>.
        </p>
      </div>
    </AuthFrame>
  );
}
