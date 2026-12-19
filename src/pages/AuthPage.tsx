import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  loginWithPassword,
  registerWithPassword,
  requestEmailOtp,
  updateCurrentUser,
  verifyEmailOtp,
} from '../api';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { env } from '../config/env';
import { PANO_ICONS } from '../lib/icons';
import { useAuth } from '../state/AuthContext';

type AuthMode = 'otp' | 'password';
type OtpStep = 'email' | 'code' | 'displayName';
type PasswordAction = 'login' | 'register';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { currentUser, returnTo, setReturnTo, setCurrentUser } = useAuth();

  const stateReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
  const queryReturnTo = searchParams.get('returnTo');
  const destination = stateReturnTo || queryReturnTo || returnTo || '/';

  const [mode, setMode] = useState<AuthMode>('otp');
  const [otpStep, setOtpStep] = useState<OtpStep>('email');
  const [passwordAction, setPasswordAction] = useState<PasswordAction>('login');

  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  const [isPending, setIsPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (stateReturnTo) {
      setReturnTo(stateReturnTo);
    } else if (queryReturnTo) {
      setReturnTo(queryReturnTo);
    }
  }, [stateReturnTo, queryReturnTo, setReturnTo]);

  useEffect(() => {
    if (currentUser && otpStep !== 'displayName') {
      const target = destination === '/auth' ? '/' : destination;
      setReturnTo(null);
      navigate(target, { replace: true });
    }
  }, [currentUser, otpStep, destination, navigate, setReturnTo]);

  const finishAuth = () => {
    const target = destination === '/auth' ? '/' : destination;
    setReturnTo(null);
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['event-detail'] });
    navigate(target, { replace: true });
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = email.trim();
    if (!trimmed.includes('@') || trimmed.length < 5) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    setIsPending(true);
    try {
      await requestEmailOtp({ email: trimmed });
      setOtpStep('code');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setIsPending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (otpCode.trim().length !== 6) {
      setErrorMsg('Enter the 6-digit verification code.');
      return;
    }
    setIsPending(true);
    try {
      const res = await verifyEmailOtp({ email: email.trim(), code: otpCode.trim() });
      setCurrentUser(res.user);
      if (res.isNewUser) {
        setDisplayName(res.user.displayName);
        setOtpStep('displayName');
      } else {
        finishAuth();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setIsPending(false);
    }
  };

  const handleSaveNewUserDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Enter a short display name (at least 2 characters).');
      return;
    }
    setIsPending(true);
    try {
      const updated = await updateCurrentUser({ displayName: trimmed });
      setCurrentUser(updated);
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save display name.');
    } finally {
      setIsPending(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (password.length < 6 && passwordAction === 'register') {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (passwordAction === 'register' && displayName.trim().length < 2) {
      setErrorMsg('Enter your display name (at least 2 characters).');
      return;
    }

    setIsPending(true);
    try {
      const res =
        passwordAction === 'register'
          ? await registerWithPassword({
              email: trimmedEmail,
              password,
              displayName: displayName.trim(),
            })
          : await loginWithPassword({ email: trimmedEmail, password });
      setCurrentUser(res.user);
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsPending(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setErrorMsg(null);
    setMode(nextMode);
    if (nextMode === 'otp') {
      setOtpStep('email');
    }
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll flex h-full flex-col overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Sign in"
          onBack={() => navigate('/')}
          backAriaLabel="Back to Explore"
          maxWidthClass="max-w-md"
        />

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 pb-16">
          <div className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="pano-h1 text-[var(--color-text-primary)]">
                {otpStep === 'displayName'
                  ? 'Welcome to Pano'
                  : mode === 'otp'
                    ? otpStep === 'code'
                      ? 'Check your email'
                      : `Sign in to ${env.appName}`
                    : passwordAction === 'register'
                      ? 'Create an account'
                      : 'Sign in with password'}
              </h1>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                {otpStep === 'displayName'
                  ? 'Choose a short display name so Lusaka attendees know who is hosting.'
                  : mode === 'otp'
                    ? otpStep === 'code'
                      ? `Enter the 6-digit code sent to ${email.trim()}.`
                      : 'Host Lusaka gatherings, manage your events, and keep your preferences synced.'
                    : passwordAction === 'register'
                      ? 'Create a password-based account for Lusaka events.'
                      : 'Use your email and password to continue.'}
              </p>
            </div>

            {/* EMAIL OTP — STEP 1: EMAIL */}
            {mode === 'otp' && otpStep === 'email' && (
              <form onSubmit={handleRequestOtp} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setEmail(e.target.value);
                    }}
                    placeholder="you@example.zm"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>

                {env.enableDevControls && (
                  <p className="m-0 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                    Demo mode: use code <strong className="tabular-nums">123456</strong>. Sign in as{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setEmail('admin@pano.zm');
                      }}
                      className="font-semibold text-[var(--color-primary-text)] underline underline-offset-2"
                    >
                      admin@pano.zm
                    </button>{' '}
                    to test Admin console.
                  </p>
                )}

                {errorMsg && (
                  <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Sending code…' : 'Continue with email code'}
                </button>
              </form>
            )}

            {/* EMAIL OTP — STEP 2: 6-DIGIT CODE */}
            {mode === 'otp' && otpStep === 'code' && (
              <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-otp"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    6-digit code
                  </label>
                  <input
                    id="auth-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="123456"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-h3-size)] tracking-[0.25em] font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums"
                  />
                </div>

                {env.enableDevControls && (
                  <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    Demo mode: use code 123456
                  </p>
                )}

                {errorMsg && (
                  <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Verifying…' : 'Verify & continue'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setOtpCode('');
                    setOtpStep('email');
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  Use a different email
                </button>
              </form>
            )}

            {/* EMAIL OTP — STEP 3: NEW USER DISPLAY NAME */}
            {mode === 'otp' && otpStep === 'displayName' && (
              <form onSubmit={handleSaveNewUserDisplayName} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-new-name"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Display name
                  </label>
                  <input
                    id="auth-new-name"
                    type="text"
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setDisplayName(e.target.value);
                    }}
                    placeholder="e.g. Chanda Banda"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Saving…' : 'Continue'}
                </button>
              </form>
            )}

            {/* PASSWORD LOGIN / REGISTER */}
            {mode === 'password' && (
              <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
                <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1">
                  <button
                    type="button"
                    aria-pressed={passwordAction === 'login'}
                    onClick={() => {
                      setErrorMsg(null);
                      setPasswordAction('login');
                    }}
                    className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                      passwordAction === 'login'
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    aria-pressed={passwordAction === 'register'}
                    onClick={() => {
                      setErrorMsg(null);
                      setPasswordAction('register');
                    }}
                    className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                      passwordAction === 'register'
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {passwordAction === 'register' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-pwd-name"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Display name
                    </label>
                    <input
                      id="auth-pwd-name"
                      type="text"
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => {
                        setErrorMsg(null);
                        setDisplayName(e.target.value);
                      }}
                      placeholder="e.g. Mutale Mwamba"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-pwd-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-pwd-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setEmail(e.target.value);
                    }}
                    placeholder="you@example.zm"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-pwd-input"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Password
                  </label>
                  <input
                    id="auth-pwd-input"
                    type="password"
                    autoComplete={passwordAction === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setPassword(e.target.value);
                    }}
                    placeholder="Minimum 6 characters"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending
                    ? 'Please wait…'
                    : passwordAction === 'register'
                      ? 'Create account'
                      : 'Sign in'}
                </button>
              </form>
            )}

            {/* Mode switcher link */}
            {otpStep !== 'displayName' && (
              <div className="border-t border-[var(--color-border-divider)] pt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'otp' ? 'password' : 'otp')}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                >
                  {mode === 'otp' ? 'Use password instead' : 'Use email code instead'}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </AppShell>
  );
};
