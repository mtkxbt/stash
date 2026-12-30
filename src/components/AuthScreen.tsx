import { Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { getAuthErrorMessage, getUserErrorMessage } from '../lib/errors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { Spinner } from './Spinner';
import type { ThemeMode } from '../types/stash';

export type AuthViewMode = 'login' | 'signup' | 'forgot' | 'reset';

interface AuthScreenProps {
  mode: AuthViewMode;
  onChangeMode: (mode: AuthViewMode) => void;
  onPasswordProvided: (password: string) => void;
  onPasswordCleared: () => void;
  onPasswordResetComplete: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function AuthScreen({
  mode,
  onChangeMode,
  onPasswordProvided,
  onPasswordCleared,
  onPasswordResetComplete,
  theme,
  onToggleTheme,
}: AuthScreenProps) {
  const allowSignup =
    String(import.meta.env.VITE_ALLOW_SIGNUP ?? '').trim().toLowerCase() === 'true';
  const currentMode: AuthViewMode =
    mode === 'signup' && !allowSignup ? 'login' : mode;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: AuthViewMode) => {
    if (next === 'signup' && !allowSignup) return;
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    onChangeMode(next);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setError(null);
    setNotice(null);
    setSubmitting(true);
    let passwordProvided = false;

    try {
      if (currentMode === 'login') {
        onPasswordProvided(password);
        passwordProvided = true;
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          onPasswordCleared();
          passwordProvided = false;
          setError(getAuthErrorMessage(signInError, 'Could not sign in. Please try again.'));
        }
      } else if (currentMode === 'signup') {
        if (password.length < 6) {
          setError('Password is too short.');
          return;
        }
        onPasswordProvided(password);
        passwordProvided = true;
        const { data: signUpData, error: signUpError } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
          });
        if (signUpError) {
          onPasswordCleared();
          passwordProvided = false;
          setError(getAuthErrorMessage(signUpError, 'Could not create your account. Please try again.'));
        } else if (!signUpData.session) {
          onPasswordCleared();
          passwordProvided = false;
          setNotice('Check your email to confirm your account.');
        }
      } else if (currentMode === 'forgot') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: window.location.origin,
          }
        );
        if (resetError) {
          setError(getAuthErrorMessage(resetError, 'Could not send the reset link. Please try again.'));
        } else {
          setNotice('Password reset link sent.');
        }
      } else if (currentMode === 'reset') {
        if (password.length < 6) {
          setError('Password is too short.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        onPasswordProvided(password);
        passwordProvided = true;
        const { error: updateError } = await supabase.auth.updateUser({
          password,
        });
        if (updateError) {
          onPasswordCleared();
          passwordProvided = false;
          setError(getAuthErrorMessage(updateError, 'Could not update your password. Please try again.'));
        } else {
          setNotice('Password updated.');
          onPasswordResetComplete();
        }
      }
    } catch (err) {
      if (passwordProvided) onPasswordCleared();
      setError(getUserErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    currentMode === 'signup'
      ? 'Create Account'
      : currentMode === 'forgot'
        ? 'Forgot Password'
        : currentMode === 'reset'
          ? 'Reset Password'
          : 'Sign In';

  const submitLabel =
    currentMode === 'signup'
      ? 'Sign Up'
      : currentMode === 'forgot'
        ? 'Send'
        : currentMode === 'reset'
          ? 'Reset'
          : 'Sign In';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink transition-colors">
      {/* Subtle theme toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="font-brand text-2xl font-semibold leading-none tracking-tight text-ink">
            Stash
          </span>
        </div>

        <div className="rounded-xl border border-border-hairline bg-surface p-6">
          {!isSupabaseConfigured ? (
            <div className="space-y-3 text-center">
              <h1 className="font-display text-lg font-semibold text-ink">
                Connect Supabase
              </h1>
              <p className="text-sm text-ink-muted">
                Add <code className="text-xs font-medium text-ink">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-xs font-medium text-ink">VITE_SUPABASE_ANON_KEY</code> to{' '}
                <code className="text-xs font-medium text-ink">.env</code>, then run{' '}
                <code className="text-xs font-medium text-ink">supabase/schema.sql</code> in the SQL Editor.
              </p>
            </div>
          ) : (
            <>
              <h1 className="font-display text-lg font-semibold text-ink">
                {title}
              </h1>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-[10px] border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="mt-4 rounded-[10px] border border-active/25 bg-active-soft px-3 py-2 text-xs text-active"
                >
                  {notice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                {currentMode !== 'reset' && (
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    aria-label="Email"
                    className="h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none"
                  />
                )}

                {currentMode !== 'forgot' && (
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={currentMode === 'login' ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    aria-label="Password"
                    className="h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none"
                  />
                )}

                {currentMode === 'reset' && (
                  <input
                    id="auth-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm"
                    aria-label="Confirm Password"
                    className="h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none"
                  />
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  aria-busy={submitting}
                  className="relative inline-flex h-9 w-full items-center justify-center rounded-full border border-accent-border bg-accent px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className={submitting ? 'invisible' : ''}>{submitLabel}</span>
                  {submitting && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Spinner />
                    </span>
                  )}
                </button>
              </form>

              <div className={`mt-4 flex items-center gap-2 text-sm text-ink-muted ${allowSignup ? 'justify-between' : 'justify-center'}`}>
                {currentMode === 'login' && (
                  <>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="rounded-[6px] border border-transparent px-1 py-0.5 transition-colors hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                    >
                      Reset Password
                    </button>
                    {allowSignup && (
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="rounded-[6px] border border-transparent px-1 py-0.5 font-medium text-accent-ink transition-opacity hover:opacity-80 focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                      >
                        Sign Up
                      </button>
                    )}
                  </>
                )}

                {currentMode === 'signup' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="mx-auto rounded-[6px] border border-transparent px-1 py-0.5 transition-colors hover:text-ink focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                  >
                    Already have an account? <span className="font-medium text-accent-ink">Sign In</span>
                  </button>
                )}

                {(currentMode === 'forgot' || currentMode === 'reset') && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="mx-auto rounded-[6px] border border-transparent px-1 py-0.5 font-medium text-accent-ink transition-opacity hover:opacity-80 focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
