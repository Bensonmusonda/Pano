import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  loginWithPassword,
  registerWithPassword,
  requestEmailOtp,
  resetPasswordWithOtp,
  updateCurrentUser,
  verifyEmailOtp,
} from '../api';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { env } from '../config/env';
import { PANO_ICONS } from '../lib/icons';
import { getPasswordRuleChecks, validatePasswordStrength } from '../lib/password';
import { useAuth } from '../state/AuthContext';

type AuthTab = 'signin' | 'create';
type AuthSubStep =
  | 'form'
  | 'otp-email'
  | 'otp-code'
  | 'display-name'
  | 'reset-email'
  | 'reset-confirm';

interface AuthLocationState {
  returnTo?: string;
  tab?: AuthTab;
}

function isValidEmailFormat(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { currentUser, returnTo, setReturnTo, setCurrentUser } = useAuth();

  const locationState = location.state as AuthLocationState | null;
  const stateReturnTo = locationState?.returnTo;
  const queryReturnTo = searchParams.get('returnTo');
  const destination = stateReturnTo || queryReturnTo || returnTo || '/';

  const requestedTab: AuthTab =
    searchParams.get('tab') === 'create' || locationState?.tab === 'create'
      ? 'create'
      : 'signin';

  const [activeTab, setActiveTab] = useState<AuthTab>(requestedTab);
  const [subStep, setSubStep] = useState<AuthSubStep>('form');

  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    if (subStep === 'form') {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, subStep]);

  useEffect(() => {
    if (currentUser && subStep !== 'display-name') {
      const target = destination === '/auth' ? '/' : destination;
      setReturnTo(null);
      navigate(target, { replace: true });
    }
  }, [currentUser, subStep, destination, navigate, setReturnTo]);

  const finishAuth = () => {
    const target = destination === '/auth' ? '/' : destination;
    setReturnTo(null);
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['event-detail'] });
    navigate(target, { replace: true });
  };

  const switchTab = (nextTab: AuthTab) => {
    setErrorMsg(null);
    setActiveTab(nextTab);
    setSubStep('form');
    setShowPassword(false);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'create') {
      nextParams.set('tab', 'create');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const sendOtpForEmail = async (
    targetEmail: string,
    nextStep: 'otp-code' | 'reset-confirm' = 'otp-code',
  ) => {
    setErrorMsg(null);
    const trimmed = targetEmail.trim();
    if (!isValidEmailFormat(trimmed)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    setIsPending(true);
    try {
      await requestEmailOtp({ email: trimmed });
      setEmail(trimmed);
      setOtpCode('');
      if (nextStep === 'reset-confirm') {
        setPassword('');
        setShowPassword(false);
      }
      setSubStep(nextStep);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setIsPending(false);
    }
  };

  const handleStartEmailCode = async () => {
    setErrorMsg(null);
    const trimmed = email.trim();
    if (isValidEmailFormat(trimmed)) {
      await sendOtpForEmail(trimmed, 'otp-code');
    } else {
      setSubStep('otp-email');
    }
  };

  const handleStartPasswordReset = async () => {
    setErrorMsg(null);
    const trimmed = email.trim();
    if (isValidEmailFormat(trimmed)) {
      await sendOtpForEmail(trimmed, 'reset-confirm');
    } else {
      setSubStep('reset-email');
    }
  };

  const handleRequestOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtpForEmail(email, 'otp-code');
  };

  const handleRequestResetOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtpForEmail(email, 'reset-confirm');
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email.trim();
    if (otpCode.trim().length !== 6) {
      setErrorMsg('Enter the 6-digit verification code sent to your email.');
      return;
    }
    const passwordError = validatePasswordStrength(password, trimmedEmail);
    if (passwordError) {
      setErrorMsg(passwordError);
      return;
    }
    setIsPending(true);
    try {
      const res = await resetPasswordWithOtp({
        email: trimmedEmail,
        code: otpCode.trim(),
        newPassword: password,
      });
      setCurrentUser(res.user);
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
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
    const providedName = displayName.trim();
    setIsPending(true);
    try {
      const res = await verifyEmailOtp({
        email: email.trim(),
        code: otpCode.trim(),
        displayName: providedName.length >= 2 ? providedName : undefined,
      });
      setCurrentUser(res.user);
      if (res.isNewUser && providedName.length < 2) {
        setDisplayName(res.user.displayName);
        setSubStep('display-name');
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

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email.trim();
    if (!isValidEmailFormat(trimmedEmail)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Enter your password.');
      return;
    }
    setIsPending(true);
    try {
      const res = await loginWithPassword({ email: trimmedEmail, password });
      setCurrentUser(res.user);
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsPending(false);
    }
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Enter your display name (at least 2 characters).');
      return;
    }
    if (!isValidEmailFormat(trimmedEmail)) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    const passwordError = validatePasswordStrength(password, trimmedEmail);
    if (passwordError) {
      setErrorMsg(passwordError);
      return;
    }

    setIsPending(true);
    try {
      const res = await registerWithPassword({
        email: trimmedEmail,
        password,
        displayName: trimmedName,
      });
      setCurrentUser(res.user);
      finishAuth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setIsPending(false);
    }
  };

  const ruleChecks = getPasswordRuleChecks(password);

  const pageTitle =
    subStep === 'display-name'
      ? 'Welcome'
      : subStep === 'otp-code'
        ? 'Verify email'
        : subStep === 'reset-email' || subStep === 'reset-confirm'
          ? 'Reset password'
          : activeTab === 'create'
            ? 'Create account'
            : 'Sign in';

  const heading =
    subStep === 'display-name'
      ? 'Welcome to Pano'
      : subStep === 'otp-code'
        ? 'Check your email'
        : subStep === 'otp-email'
          ? activeTab === 'create'
            ? 'Create account with email code'
            : 'Sign in with email code'
          : subStep === 'reset-email'
            ? 'Reset your password'
            : subStep === 'reset-confirm'
              ? 'Choose a new password'
              : activeTab === 'create'
                ? `Create your ${env.appName} account`
                : `Sign in to ${env.appName}`;

  const subtitle =
    subStep === 'display-name'
      ? 'Choose a short display name so Lusaka attendees know who is hosting.'
      : subStep === 'otp-code'
        ? `Enter the 6-digit code sent to ${email.trim()}.`
        : subStep === 'otp-email'
          ? 'We will email you a one-time 6-digit verification code — no password needed.'
          : subStep === 'reset-email'
            ? 'Enter your account email and we will send a 6-digit code to set a new password.'
            : subStep === 'reset-confirm'
              ? `Enter the 6-digit code sent to ${email.trim()} and pick a new password.`
              : activeTab === 'create'
                ? 'Join Lusaka hosts and attendees to publish gatherings and sync saved events.'
                : 'Host Lusaka gatherings, manage your events, and keep your preferences synced.';

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll flex h-full flex-col overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title={pageTitle}
          onBack={() => {
            if (subStep === 'otp-code') {
              setErrorMsg(null);
              setSubStep('otp-email');
            } else if (subStep === 'reset-confirm') {
              setErrorMsg(null);
              setSubStep('reset-email');
            } else if (subStep === 'otp-email' || subStep === 'reset-email') {
              setErrorMsg(null);
              setSubStep('form');
            } else {
              navigate('/');
            }
          }}
          backAriaLabel={subStep === 'form' ? 'Back to Explore' : 'Back'}
          maxWidthClass="max-w-md"
        />

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 pb-16">
          <div className="space-y-6">
            {/* Top Tabs: Sign in | Create account */}
            {subStep === 'form' && (
              <div
                role="tablist"
                aria-label="Account access"
                className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'signin'}
                  onClick={() => switchTab('signin')}
                  className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                    activeTab === 'signin'
                      ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'create'}
                  onClick={() => switchTab('create')}
                  className={`min-h-[48px] rounded-[var(--radius-sm)] text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                    activeTab === 'create'
                      ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  Create account
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <h1 className="pano-h1 text-[var(--color-text-primary)]">{heading}</h1>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                {subtitle}
              </p>
            </div>

            {/* SIGN IN FORM */}
            {subStep === 'form' && activeTab === 'signin' && (
              <form onSubmit={handleSignInSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="signin-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="signin-email"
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
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="signin-password"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => void handleStartPasswordReset()}
                      className="text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] hover:underline underline-offset-2 disabled:opacity-60"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setErrorMsg(null);
                        setPassword(e.target.value);
                      }}
                      placeholder="Enter your password"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-3.5 pr-12 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0 top-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <Icon
                        icon={showPassword ? PANO_ICONS.eyeClosed : PANO_ICONS.eye}
                        width={20}
                        height={20}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p role="alert" className="pano-alert-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Signing in…' : 'Sign in'}
                </button>

                <div className="relative flex items-center py-1">
                  <div className="h-[1px] flex-1 bg-[var(--color-border-divider)]" />
                  <span className="px-3 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)]">
                    or
                  </span>
                  <div className="h-[1px] flex-1 bg-[var(--color-border-divider)]" />
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => void handleStartEmailCode()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-5 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors disabled:opacity-60"
                >
                  <Icon icon={PANO_ICONS.envelope} width={18} height={18} aria-hidden="true" />
                  <span>Sign in with email code</span>
                </button>
              </form>
            )}

            {/* CREATE ACCOUNT FORM */}
            {subStep === 'form' && activeTab === 'create' && (
              <form onSubmit={handleCreateAccountSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="create-name"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Display name
                  </label>
                  <input
                    id="create-name"
                    type="text"
                    autoComplete="name"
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

                <div className="space-y-1.5">
                  <label
                    htmlFor="create-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="create-email"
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

                <div className="space-y-2">
                  <label
                    htmlFor="create-password"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="create-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setErrorMsg(null);
                        setPassword(e.target.value);
                      }}
                      placeholder="Create a password"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-3.5 pr-12 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0 top-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <Icon
                        icon={showPassword ? PANO_ICONS.eyeClosed : PANO_ICONS.eye}
                        width={20}
                        height={20}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Concise password requirements */}
                  <ul
                    aria-label="Password requirements"
                    className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 pt-0.5 text-[var(--text-caption-size)]"
                  >
                    {(
                      [
                        { ok: ruleChecks.minLength, label: '8+ characters' },
                        { ok: ruleChecks.hasUppercase, label: 'Uppercase (A–Z)' },
                        { ok: ruleChecks.hasLowercase, label: 'Lowercase (a–z)' },
                        { ok: ruleChecks.hasNumber, label: 'Number (0–9)' },
                      ] as const
                    ).map((rule) => (
                      <li
                        key={rule.label}
                        className={`flex items-center gap-1.5 transition-colors ${
                          rule.ok
                            ? 'font-medium text-[var(--color-primary-text)]'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        <Icon
                          icon={PANO_ICONS.check}
                          width={14}
                          height={14}
                          aria-hidden="true"
                          className={rule.ok ? 'opacity-100' : 'opacity-35'}
                        />
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {errorMsg && (
                  <p role="alert" className="pano-alert-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Creating account…' : 'Create account'}
                </button>

                <div className="relative flex items-center py-1">
                  <div className="h-[1px] flex-1 bg-[var(--color-border-divider)]" />
                  <span className="px-3 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)]">
                    or
                  </span>
                  <div className="h-[1px] flex-1 bg-[var(--color-border-divider)]" />
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => void handleStartEmailCode()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-5 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors disabled:opacity-60"
                >
                  <Icon icon={PANO_ICONS.envelope} width={18} height={18} aria-hidden="true" />
                  <span>Create account with email code</span>
                </button>
              </form>
            )}

            {/* OTP STEP 1: SINGLE-FIELD EMAIL */}
            {subStep === 'otp-email' && (
              <form onSubmit={handleRequestOtpSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-otp-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-otp-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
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
                  <p role="alert" className="pano-alert-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Sending code…' : 'Send 6-digit code'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSubStep('form');
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  {activeTab === 'create' ? 'Back to Create account' : 'Back to password sign-in'}
                </button>
              </form>
            )}

            {/* OTP STEP 2: 6-DIGIT CODE */}
            {subStep === 'otp-code' && (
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
                    autoFocus
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="000000"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-h3-size)] tracking-[0.25em] font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums"
                  />
                </div>

                {env.enableDevControls && (
                  <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    Demo mode: use code 123456
                  </p>
                )}

                {errorMsg && (
                  <p role="alert" className="pano-alert-error">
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
                    setSubStep('otp-email');
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  Use a different email
                </button>
              </form>
            )}

            {/* PASSWORD RESET STEP 1: EMAIL */}
            {subStep === 'reset-email' && (
              <form onSubmit={handleRequestResetOtpSubmit} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-reset-email"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-reset-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setEmail(e.target.value);
                    }}
                    placeholder="you@example.zm"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="pano-alert-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Sending code…' : 'Send 6-digit reset code'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSubStep('form');
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  Back to Sign in
                </button>
              </form>
            )}

            {/* PASSWORD RESET STEP 2: CODE + NEW PASSWORD */}
            {subStep === 'reset-confirm' && (
              <form onSubmit={handleConfirmPasswordReset} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-reset-otp"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    6-digit code
                  </label>
                  <input
                    id="auth-reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setErrorMsg(null);
                      setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="000000"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-h3-size)] tracking-[0.25em] font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="auth-reset-password"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-reset-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setErrorMsg(null);
                        setPassword(e.target.value);
                      }}
                      placeholder="Create a new password"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-3.5 pr-12 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0 top-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <Icon
                        icon={showPassword ? PANO_ICONS.eyeClosed : PANO_ICONS.eye}
                        width={20}
                        height={20}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <ul
                    aria-label="Password requirements"
                    className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 pt-0.5 text-[var(--text-caption-size)]"
                  >
                    {(
                      [
                        { ok: ruleChecks.minLength, label: '8+ characters' },
                        { ok: ruleChecks.hasUppercase, label: 'Uppercase (A–Z)' },
                        { ok: ruleChecks.hasLowercase, label: 'Lowercase (a–z)' },
                        { ok: ruleChecks.hasNumber, label: 'Number (0–9)' },
                      ] as const
                    ).map((rule) => (
                      <li
                        key={rule.label}
                        className={`flex items-center gap-1.5 transition-colors ${
                          rule.ok
                            ? 'font-medium text-[var(--color-primary-text)]'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        <Icon
                          icon={PANO_ICONS.check}
                          width={14}
                          height={14}
                          aria-hidden="true"
                          className={rule.ok ? 'opacity-100' : 'opacity-35'}
                        />
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {env.enableDevControls && (
                  <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    Demo mode: use code 123456
                  </p>
                )}

                {errorMsg && (
                  <p role="alert" className="pano-alert-error">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {isPending ? 'Updating password…' : 'Reset password & sign in'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSubStep('otp-code');
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  Just sign in with this code instead
                </button>
              </form>
            )}

            {/* OTP STEP 3: QUICK DISPLAY NAME (+ SKIP) */}
            {subStep === 'display-name' && (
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
                    autoFocus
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
                  <p role="alert" className="pano-alert-error">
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

                <button
                  type="button"
                  disabled={isPending}
                  onClick={finishAuth}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  Skip for now
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    </AppShell>
  );
};
