import { Check, Copy } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { getUserErrorMessage } from '../lib/errors';
import { Spinner } from './Spinner';

export type VaultModalMode =
  | 'create'
  | 'unlock'
  | 'recover'
  | 'recovery-key'
  | 'error';

interface VaultModalProps {
  mode: VaultModalMode;
  recoveryKey?: string | null;
  errorMessage?: string | null;
  onPasswordSubmit: (password: string) => Promise<void>;
  onRecover: (secret: string) => Promise<void>;
  onConfirmRecoveryKey: () => void;
  onSignOut: () => void;
}

export function VaultModal({
  mode,
  recoveryKey,
  errorMessage,
  onPasswordSubmit,
  onRecover,
  onConfirmRecoveryKey,
  onSignOut,
}: VaultModalProps) {
  const [password, setPassword] = useState('');
  const [recoverySecret, setRecoverySecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPassword('');
    setRecoverySecret('');
    setError(null);
    setSubmitting(false);
    setCopied(false);
  }, [mode]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (mode === 'create' || mode === 'unlock') {
      if (!password) {
        setError('Enter your account password.');
        return;
      }
    } else if (mode === 'recover') {
      if (!recoverySecret.trim()) {
        setError('Enter your Recovery Key or previous password.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'create' || mode === 'unlock') {
        await onPasswordSubmit(password);
        setPassword('');
      } else if (mode === 'recover') {
        await onRecover(recoverySecret);
        setRecoverySecret('');
      }
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          mode === 'create'
            ? 'Could not create your vault. Please try again.'
            : 'Could not unlock your vault. Please try again.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRecoveryKey = async () => {
    if (!recoveryKey) return;
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setCopied(true);
    } catch {
      setError('Could not copy. Select and copy manually.');
    }
  };

  const inputClass =
    'h-9 w-full rounded-[10px] border border-border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted outline-none shadow-none focus:border-focus-ring focus:outline-none focus:shadow-none';
  const primaryButtonClass =
    'relative inline-flex h-9 w-full items-center justify-center rounded-full border border-accent-border bg-accent px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-60';
  const secondaryButtonClass =
    'inline-flex h-9 w-full items-center justify-center rounded-full border border-border-hairline bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-subtle focus-visible:border-focus-ring focus-visible:outline-none focus-visible:shadow-none disabled:opacity-60';

  const isRecoveryKeyMode = mode === 'recovery-key';
  const isErrorMode = mode === 'error';
  const title =
    mode === 'create'
      ? 'Create Vault'
      : mode === 'recover'
        ? 'Recovery Key'
        : mode === 'recovery-key'
          ? 'Recovery Key'
          : mode === 'error'
            ? 'Vault Unavailable'
            : 'Unlock Vault';
  const displayError = error ?? (isErrorMode ? errorMessage : null);
  const submitLabel =
    mode === 'create'
      ? 'Create'
      : mode === 'recover'
        ? 'Recover'
        : 'Unlock';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-modal-title"
    >
      <div className="w-full max-w-sm animate-stash-sheet rounded-xl border border-border-hairline bg-surface p-5 shadow-md">
        <h2
          id="vault-modal-title"
          className="font-display text-center text-lg font-semibold text-ink"
        >
          {title}
        </h2>

        {displayError && (
          <div
            role="alert"
            className="mt-4 rounded-[10px] border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            {displayError}
          </div>
        )}

        {isErrorMode ? (
          <div className="mt-5">
            <button type="button" onClick={onSignOut} className={secondaryButtonClass}>
              Sign Out
            </button>
          </div>
        ) : isRecoveryKeyMode ? (
          <div className="mt-4 space-y-4">
            <p className="text-center text-sm text-ink-muted">
              Save this key. It will not be shown again.
            </p>
            <div className="select-all break-all rounded-[10px] border border-border-hairline bg-pearl px-3 py-3 text-center text-sm font-semibold tracking-wide text-ink tabular-nums">
              {recoveryKey}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyRecoveryKey()}
                className={secondaryButtonClass}
              >
                {copied ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!recoveryKey}
                onClick={onConfirmRecoveryKey}
                className={primaryButtonClass}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <p className="text-center text-sm text-ink-muted">
              {mode === 'create'
                ? 'Enter your current account password to encrypt your vault.'
                : mode === 'recover'
                  ? 'Enter your Recovery Key or previous password to re-encrypt this vault with your current login password.'
                  : 'Enter your current account password to unlock your vault.'}
            </p>

            {mode === 'recover' ? (
              <input
                type="text"
                autoComplete="off"
                autoFocus
                value={recoverySecret}
                onChange={(e) => {
                  setRecoverySecret(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Recovery Key or Previous Password"
                aria-label="Recovery Key or Previous Password"
                className={`${inputClass} tabular-nums`}
              />
            ) : (
              <input
                type="password"
                autoComplete="off"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Account Password"
                aria-label="Account Password"
                className={inputClass}
              />
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={onSignOut}
                className={secondaryButtonClass}
              >
                Sign Out
              </button>
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className={primaryButtonClass}
              >
                <span className={submitting ? 'invisible' : ''}>
                  {submitLabel}
                </span>
                {submitting && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Spinner />
                  </span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
