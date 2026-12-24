'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { Info } from 'lucide-react';

interface AccountLinkingProps {
  email: string;
  provider: 'google' | 'credentials';
  onCancel?: () => void;
  onSuccess?: () => void;
}

export default function AccountLinking({
  email,
  provider,
  onCancel,
  onSuccess,
}: AccountLinkingProps) {
  const [password, setPassword] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [error, setError] = useState('');

  const handleLinkAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLinking(true);

    try {
      const result = await signIn('credentials', {
        redirect: false,
        email,
        password,
      });

      if (result?.error) {
        setError('Invalid password. Please try again.');
        setIsLinking(false);
        return;
      }

      const linkResult = await fetch('/api/auth/link-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          provider,
        }),
      });

      if (!linkResult.ok) {
        const errorData = await linkResult.json();
        setError(errorData.message || 'Failed to link account. Please try again.');
        setIsLinking(false);
        return;
      }

      if (provider === 'google') {
        await signIn('google', {
          callbackUrl: '/dashboard',
        });
      }

      onSuccess?.();
    } catch {
      setError('Failed to link account. Please try again.');
      setIsLinking(false);
    }
  };

  return (
    <div
      className="w-full bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-5"
      role="region"
      aria-labelledby="account-linking-title"
      aria-describedby="account-linking-description"
    >
      <div className="flex items-center gap-2.5 mb-3">
        <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
        <h2 id="account-linking-title" className="text-base font-bold text-blue-950 dark:text-blue-100">
          Link Your Account
        </h2>
      </div>

      <p id="account-linking-description" className="text-sm text-blue-900 dark:text-blue-200 mb-4">
        An account with <strong>{email}</strong> already exists. Enter your password to link your{' '}
        {provider === 'google' ? 'Google' : 'email'} account.
      </p>

      {error && (
        <div
          className="mb-4 p-3 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg text-sm text-red-700 dark:text-red-300 font-medium"
          role="alert"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleLinkAccount} className="space-y-4">
        <div>
          <label
            htmlFor="link-password"
            className="block text-sm font-semibold text-blue-950 dark:text-blue-100 mb-1.5"
          >
            Password
          </label>
          <input
            id="link-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your FreeBay password"
            className="w-full px-3.5 py-2.5 border border-blue-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            required
            disabled={isLinking}
          />
        </div>

        <div className="flex gap-3 pt-1">
          <button
            type="submit"
            disabled={isLinking || !password}
            className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            aria-busy={isLinking}
          >
            {isLinking ? 'Linking...' : 'Link Account'}
          </button>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isLinking}
              className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-blue-300 dark:border-slate-700 text-blue-800 dark:text-slate-200 text-sm font-semibold rounded-lg hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-4 pt-3 border-t border-blue-200 dark:border-blue-500/30">
        <p className="text-xs text-blue-800 dark:text-blue-300 text-center">
          Forgot your password? Contact your FreeBay administrator for account recovery.
        </p>
      </div>
    </div>
  );
}
