'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import OAuthError from '@/components/OAuth/OAuthError';
import AccountLinking from '@/components/OAuth/AccountLinking';
import DividerWithText from '@/components/OAuth/DividerWithText';

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialErrorParam = searchParams.get('error');
  const initialEmailParam = searchParams.get('email');
  const isInitialLinkingError =
    (initialErrorParam === 'EmailCreateAccount' ||
      initialErrorParam === 'OAuthAccountNotLinked') &&
    Boolean(initialEmailParam);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthError, setOAuthError] = useState<string | null>(initialErrorParam);
  const [showAccountLinking, setShowAccountLinking] = useState(isInitialLinkingError);
  const [linkingEmail, setLinkingEmail] = useState(
    isInitialLinkingError ? initialEmailParam ?? '' : ''
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOAuthError(null);
    setIsSubmitting(true);

    try {
      const result = await signIn('credentials', {
        redirect: false,
        email,
        password,
      });

      if (result?.error) {
        setError(result.error);
        setIsSubmitting(false);
      } else {
        router.push('/');
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
      setIsSubmitting(false);
    }
  };

  if (showAccountLinking && linkingEmail) {
    return (
      <AccountLinking
        email={linkingEmail}
        provider="google"
        onCancel={() => {
          setShowAccountLinking(false);
          setLinkingEmail('');
          setOAuthError(null);
        }}
        onSuccess={() => {
          setShowAccountLinking(false);
          router.push('/dashboard');
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5 w-full">
      {oauthError && !showAccountLinking && (
        <OAuthError
          error={oauthError}
          onDismiss={() => setOAuthError(null)}
          autoHideDuration={10000}
        />
      )}

      <GoogleSignInButton
        callbackUrl="/"
        onError={(errorMessage) => setOAuthError(errorMessage)}
      />

      <DividerWithText text="OR" />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <div
            className="p-3 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg text-sm text-red-700 dark:text-red-300 font-medium"
            role="alert"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="your@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
            required
            disabled={isSubmitting}
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
            required
            disabled={isSubmitting}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Signing In...' : 'Sign In'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Don&apos;t have an account?{' '}
        <Link
          href="/register"
          className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline font-semibold"
        >
          Register here
        </Link>
      </p>
    </div>
  );
}
