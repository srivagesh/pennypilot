import { Compass, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { authApi } from '../api/endpoints';
import { Button, Card, inputClassName } from '../components/common/UiPrimitives';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { useToastStore } from '../store/toastStore';

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuthStore();
  const { setTheme } = useThemeStore();
  const pushToast = useToastStore((s) => s.push);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user, token } = await authApi.login({ email, password });
      setSession(user, token);
      if (user.themePreference) setTheme(user.themePreference);
      pushToast({ title: `Welcome back, ${user.name}`, variant: 'success' });
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid credentials'));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail('demo@pennypilot.in');
    setPassword('DemoPass@123');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slatebg-950">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
            <Compass className="h-5 w-5" />
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            PennyPilot
          </span>
        </Link>

        <Card>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Access your personal ledger, budgets, and cashflow forecast.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClassName}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClassName}
              />
            </div>

            <Button type="submit" loading={loading} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slatebg-850">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold">Seeded Demo Account</p>
                <p className="font-mono text-[11px] opacity-80">
                  demo@pennypilot.in / DemoPass@123
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={fillDemo}>
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                Fill
              </Button>
            </div>
          </div>

          <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
            New to PennyPilot?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
