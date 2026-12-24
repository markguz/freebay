'use client';

import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AlertCircle, Check, LogOut, Monitor, Moon, Shield, Sun } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { useTheme, type ThemePreference } from '@/components/ui/ThemeProvider';

interface ProfileData {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  role: string;
  linkedProviders: string[];
}

const emptySubscribe = () => () => {};

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  { id: 'light', label: 'Light', description: 'Crisp bright surface', icon: Sun },
  { id: 'dark', label: 'Dark', description: 'Low-glare dark slate', icon: Moon },
  { id: 'system', label: 'System', description: 'Match OS setting', icon: Monitor },
];

export default function SettingsPage() {
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [name, setName] = useState('');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error' | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;

    const loadProfile = async () => {
      try {
        const res = await fetch('/api/auth/user-profile');
        if (res.ok) {
          const data: ProfileData = await res.json();
          setProfile(data);
          setName(data.name || '');
        }
      } catch (err) {
        console.error('Failed to load profile:', err);
      }
    };

    void loadProfile();
  }, [status]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus('saving');
    setErrorMessage('');

    try {
      const res = await fetch('/api/auth/user-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.message || data.error || 'Failed to save changes');
        setSaveStatus('error');
        return;
      }

      setProfile((prev) => (prev ? { ...prev, name: data.user.name } : prev));
      await update({ name: data.user.name });
      setSaveStatus('saved');
      toast.success('Profile details updated.');
      window.setTimeout(() => setSaveStatus(null), 2500);
    } catch {
      setErrorMessage('An unexpected error occurred while saving.');
      setSaveStatus('error');
    }
  };

  const handleLogout = async () => {
    await signOut({ redirect: true, callbackUrl: '/login' });
  };

  if (!isMounted || status === 'loading' || status === 'unauthenticated') {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
      >
        <div
          role="status"
          aria-label="Loading settings"
          className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"
        />
      </main>
    );
  }

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Account Settings"
        subtitle="Manage your profile display name, appearance, role details, and session"
        backHref="/dashboard"
        backLabel="Back to Dashboard"
        maxWidth="4xl"
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-6"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Profile Details</h2>

          <div>
            <label
              htmlFor="display-name"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Display Name
            </label>
            <input
              id="display-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
              className="w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="email-address"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="email-address"
              type="email"
              value={profile?.email || session?.user?.email || ''}
              disabled
              className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 cursor-not-allowed"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              Email addresses are managed by your account administrator.
            </p>
          </div>

          {saveStatus === 'error' && errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2.5 p-3.5 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 rounded-lg text-sm font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center gap-4 pt-2">
            <button
              type="submit"
              disabled={saveStatus === 'saving'}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saveStatus === 'saving' ? 'Saving...' : 'Save Changes'}
            </button>
            {saveStatus === 'saved' && (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400 font-semibold"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                Saved
              </div>
            )}
          </div>
        </form>

        {/* Appearance / Theme */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Appearance</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Choose how FreeBay looks on this device.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="group" aria-label="Color theme">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isActive = theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTheme(option.id)}
                  aria-pressed={isActive}
                  className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500 text-blue-900 dark:text-blue-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500/60'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      isActive
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold">{option.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Role & Linked Providers */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Access &amp; Authentication
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-xl">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Assigned Role
              </p>
              <p className="text-slate-900 dark:text-slate-100 font-bold mt-1">
                {profile?.role || session?.user?.role || 'BUYER'}
              </p>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-xl">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Linked OAuth Providers
              </p>
              <p className="text-slate-900 dark:text-slate-100 font-bold mt-1 capitalize">
                {profile?.linkedProviders?.length
                  ? profile.linkedProviders.join(', ')
                  : 'None (Email & Password)'}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full sm:w-auto px-5 py-2.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
