const GENERIC_ERROR = 'Something went wrong. Please try again.';
const NETWORK_ERROR = 'Check your connection and try again.';

function extractMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const record = error as {
      message?: unknown;
      error_description?: unknown;
      msg?: unknown;
    };
    if (typeof record.message === 'string') return record.message;
    if (typeof record.error_description === 'string') return record.error_description;
    if (typeof record.msg === 'string') return record.msg;
  }
  return '';
}

function includesAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}

function isNetworkMessage(value: string): boolean {
  return includesAny(value, [
    'failed to fetch',
    'networkerror',
    'network request failed',
    'network error',
    'fetch failed',
    'load failed',
    'timed out',
    'timeout',
    'offline',
    'err_network',
    'econnrefused',
    'enotfound',
  ]);
}

function mapAuthMessage(message: string): string | null {
  const normalized = message.toLowerCase();
  if (!normalized) return null;

  if (
    includesAny(normalized, [
      'invalid login credentials',
      'invalid_credentials',
      'invalid credentials',
      'invalid password',
    ])
  ) {
    return 'Invalid email or password.';
  }
  if (
    includesAny(normalized, [
      'user already registered',
      'already registered',
      'already been registered',
      'user_already_exists',
      'email_exists',
    ])
  ) {
    return 'An account with this email already exists.';
  }
  if (
    includesAny(normalized, [
      'password should be at least',
      'password is too short',
      'password too short',
      'weak_password',
      'password must be at least',
    ])
  ) {
    return 'Password is too short.';
  }
  if (
    includesAny(normalized, ['email not confirmed', 'email_not_confirmed'])
  ) {
    return 'Confirm your email before signing in.';
  }
  if (
    includesAny(normalized, [
      'invalid email',
      'unable to validate email',
      'email_address_invalid',
    ])
  ) {
    return 'Enter a valid email address.';
  }
  if (
    includesAny(normalized, [
      'rate limit',
      'too many requests',
      'too many attempts',
      'over_email_send_rate_limit',
      'over_request_rate_limit',
    ])
  ) {
    return 'Too many attempts. Try again in a moment.';
  }
  if (isNetworkMessage(normalized)) {
    return NETWORK_ERROR;
  }
  return null;
}

export function getAuthErrorMessage(
  error: unknown,
  fallback = GENERIC_ERROR
): string {
  return mapAuthMessage(extractMessage(error)) ?? fallback;
}

export function getUserErrorMessage(
  error: unknown,
  fallback = GENERIC_ERROR
): string {
  const message = extractMessage(error);
  const normalized = message.toLowerCase();

  const authMessage = mapAuthMessage(message);
  if (authMessage) return authMessage;

  if (isNetworkMessage(normalized)) return NETWORK_ERROR;

  if (
    includesAny(normalized, [
      'recovery key',
      'could not recover vault',
      'invalid recovery key',
    ])
  ) {
    return 'Incorrect Recovery Key or previous password.';
  }
  if (
    includesAny(normalized, ['incorrect account password', 'incorrect password'])
  ) {
    return 'Incorrect account password.';
  }
  if (
    includesAny(normalized, [
      'password is required',
      'password required',
    ])
  ) {
    return 'Enter your password.';
  }
  if (
    includesAny(normalized, [
      'could not decrypt',
      'unable to decrypt',
      'decryption failed',
      'encrypted data is malformed',
      'encrypted receipt is malformed',
    ])
  ) {
    return 'Could not read this saved data.';
  }
  if (includesAny(normalized, ['sign in again'])) {
    return 'Sign in again to continue.';
  }
  if (includesAny(normalized, ['vault is locked', 'unlock your vault'])) {
    return 'Unlock your vault first.';
  }

  return fallback;
}
