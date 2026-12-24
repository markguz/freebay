'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  Gavel,
  Gift,
  HelpCircle,
  List,
  Plus,
  Settings,
  Shield,
} from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/ui/PageHeader';

const emptySubscribe = () => () => {};

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const { hasPermission, isAdmin, role } = usePermissions();
  const canCreateListing = hasPermission('CREATE_LISTING');
  const router = useRouter();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [memberSince, setMemberSince] = useState<string>('');
  const [profileLoaded, setProfileLoaded] = useState(false);

  useEffect(() => {
    if (status === 'authenticated' && session?.user?.email) {
      let active = true;
      const fetchMemberDate = async () => {
        try {
          const response = await fetch('/api/auth/user-profile');
          if (response.ok && active) {
            const data = await response.json();
            if (data.createdAt) {
              const date = new Date(data.createdAt);
              const formatted = date.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
              });
              setMemberSince(formatted);
            }
          }
        } catch (error) {
          console.error('Failed to fetch member date:', error);
        } finally {
          if (active) setProfileLoaded(true);
        }
      };
      void fetchMemberDate();
      return () => {
        active = false;
      };
    }
  }, [status, session?.user?.email]);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (!isMounted || status === 'loading' || status === 'unauthenticated') {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
      >
        <div
          role="status"
          aria-label="Loading dashboard"
          className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"
        />
      </main>
    );
  }

  const quickActions = [
    {
      title: 'Browse Auctions',
      description: 'Explore active items, free giveaways, and place bids',
      icon: Gavel,
      tone: 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30',
      href: '/',
    },
    {
      title: 'My Claimed Items',
      description: 'Review items you have claimed or purchased',
      icon: Gift,
      tone: 'bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30',
      href: '/dashboard/claimed',
    },
    ...(canCreateListing
      ? [
          {
            title: 'View My Listings',
            description: 'Manage your active and past auction items',
            icon: List,
            tone: 'bg-indigo-50 text-indigo-600 border-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30',
            href: '/dashboard/listings',
          },
          {
            title: 'Create Listing',
            description: 'Publish a new auction, Buy-It-Now, or free item',
            icon: Plus,
            tone: 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30',
            href: '/items/new',
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            title: 'Admin Dashboard',
            description: 'Manage users, roles, and marketplace metrics',
            icon: Shield,
            tone: 'bg-purple-50 text-purple-600 border-purple-100 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30',
            href: '/dashboard/admin',
          },
        ]
      : []),
  ];

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Dashboard"
        subtitle={`Welcome back, ${session?.user?.name || session?.user?.email || 'User'}!`}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Quick Actions */}
          <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-5">
              Quick Actions
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="group p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-500/60 hover:bg-blue-50/40 dark:hover:bg-blue-500/10 transition-all flex items-start gap-4"
                  >
                    <div
                      className={`shrink-0 w-11 h-11 rounded-xl border flex items-center justify-center ${action.tone}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {action.title}
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-snug">
                        {action.description}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Sidebar */}
          <aside className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Profile Info
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-semibold">
                  {role || session?.user?.role || 'BUYER'}
                </span>
              </div>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Email</dt>
                  <dd className="text-slate-900 dark:text-slate-100 font-semibold break-all mt-0.5">
                    {session?.user?.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Member Since
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100 font-semibold mt-0.5">
                    {memberSince || (profileLoaded ? '—' : 'Loading...')}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3">
                Account &amp; Support
              </h2>
              <nav aria-label="Account links" className="space-y-1">
                <Link
                  href="/dashboard/settings"
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    Account Settings
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                </Link>
                <Link
                  href="/dashboard/help"
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <HelpCircle className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    Help &amp; Support
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                </Link>
              </nav>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
