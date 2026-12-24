'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

interface OAuthErrorProps {
  error: string | null;
  onDismiss?: () => void;
  autoHideDuration?: number;
}

const ERROR_MESSAGES: Record<
  string,
  { title: string; description: string; suggestions: string[] }
> = {
  OAuthSignin: {
    title: 'OAuth Sign-in Error',
    description: 'There was a problem signing in with your OAuth provider.',
    suggestions: [
      'Check your internet connection',
      'Try signing in again',
      'Use email and password instead',
    ],
  },
  OAuthCallback: {
    title: 'OAuth Callback Error',
    description: 'The authentication callback failed.',
    suggestions: [
      'Clear your browser cookies',
      'Try signing in again',
      'Contact support if the problem persists',
    ],
  },
  OAuthCreateAccount: {
    title: 'Account Creation Failed',
    description: "We couldn't create your account with this provider.",
    suggestions: [
      'Check if you already have an account',
      'Try registering with email and password',
      'Contact support for assistance',
    ],
  },
  EmailCreateAccount: {
    title: 'Email Already in Use',
    description: 'An account with this email already exists.',
    suggestions: [
      'Try signing in with your email and password',
      'Use the account linking option below',
      'Reset your password if you forgot it',
    ],
  },
  OAuthAccountNotLinked: {
    title: 'Account Not Linked',
    description: 'This account is not linked to your OAuth provider.',
    suggestions: [
      'Sign in with your original method first',
      'Link your account from settings',
      'Create a new account if needed',
    ],
  },
  Default: {
    title: 'Authentication Error',
    description: 'Something went wrong during authentication.',
    suggestions: [
      'Try again',
      'Clear your browser cache',
      'Contact support if the issue continues',
    ],
  },
};

export default function OAuthError({
  error,
  onDismiss,
  autoHideDuration,
}: OAuthErrorProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (autoHideDuration && error) {
      const timer = window.setTimeout(() => {
        setIsVisible(false);
        onDismiss?.();
      }, autoHideDuration);

      return () => window.clearTimeout(timer);
    }
  }, [error, autoHideDuration, onDismiss]);

  if (!error || !isVisible) return null;

  const errorInfo = ERROR_MESSAGES[error] || ERROR_MESSAGES.Default;

  return (
    <div
      className="w-full bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl p-4"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />

        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-red-900 dark:text-red-200 mb-1">
            {errorInfo.title}
          </h3>
          <p className="text-sm text-red-800 dark:text-red-300 mb-2">{errorInfo.description}</p>

          <div className="mt-2.5">
            <p className="text-xs font-semibold text-red-900 dark:text-red-200 mb-1">
              What you can try:
            </p>
            <ul className="text-xs text-red-800 dark:text-red-300 space-y-1 list-disc list-inside">
              {errorInfo.suggestions.map((suggestion, index) => (
                <li key={index}>{suggestion}</li>
              ))}
            </ul>
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={() => {
              setIsVisible(false);
              onDismiss();
            }}
            className="shrink-0 p-1 -m-1 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg transition-colors cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
