'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import {
  Menu,
  X,
  LogOut,
  Plus,
  Gavel,
  LayoutGrid,
  List,
  Shield,
  Gift,
  Settings,
} from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function EnhancedHeader() {
  const { data: session, status } = useSession();
  const { hasPermission, isAdmin } = usePermissions();
  const pathname = usePathname();
  const canCreateListing = hasPermission('CREATE_LISTING');
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleLogout = async () => {
    await signOut({ redirect: true, callbackUrl: '/login' });
  };

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const desktopLinkClass = (href: string) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
      isActive(href)
        ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300'
        : 'text-slate-700 hover:text-blue-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
    }`;

  const mobileLinkClass = (href: string) =>
    `flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive(href)
        ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300'
        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 gap-4">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg py-1 pr-2 group"
          >
            <span className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs group-hover:bg-blue-700 transition-colors">
              <Gavel className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Free<span className="text-blue-600 dark:text-blue-400">Bay</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
            <Link
              href="/"
              aria-current={isActive('/') ? 'page' : undefined}
              className={desktopLinkClass('/')}
            >
              Browse Auctions
            </Link>

            {status === 'authenticated' && (
              <>
                <Link
                  href="/dashboard"
                  aria-current={pathname === '/dashboard' ? 'page' : undefined}
                  className={
                    pathname === '/dashboard'
                      ? 'px-3 py-2 rounded-lg text-sm font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 transition-colors whitespace-nowrap'
                      : 'px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:text-blue-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap'
                  }
                >
                  Dashboard
                </Link>
                {canCreateListing && (
                  <Link
                    href="/dashboard/listings"
                    aria-current={isActive('/dashboard/listings') ? 'page' : undefined}
                    className={desktopLinkClass('/dashboard/listings')}
                  >
                    My Listings
                  </Link>
                )}
                {isAdmin && (
                  <Link
                    href="/dashboard/admin"
                    aria-current={isActive('/dashboard/admin') ? 'page' : undefined}
                    className={desktopLinkClass('/dashboard/admin')}
                  >
                    Admin
                  </Link>
                )}
              </>
            )}
          </nav>

          {/* Desktop Right Actions */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <ThemeToggle />

            {status === 'loading' ? (
              <div
                aria-hidden="true"
                className="animate-pulse h-9 w-28 bg-slate-200 dark:bg-slate-800 rounded-lg"
              />
            ) : status === 'authenticated' && session?.user ? (
              <>
                {canCreateListing && (
                  <Link
                    href="/items/new"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    List Item
                  </Link>
                )}
                <Link
                  href="/dashboard/settings"
                  className="text-sm text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 font-medium max-w-[160px] truncate transition-colors px-1"
                  title={session.user.name || session.user.email || undefined}
                >
                  {session.user.name || session.user.email}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Logout
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors"
                >
                  Register
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Right Controls */}
          <div className="md:hidden flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label="Menu"
              aria-expanded={isOpen}
              aria-controls="mobile-nav"
              className="inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isOpen ? (
                <X className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Menu className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {isOpen && (
          <div
            id="mobile-nav"
            className="md:hidden pb-4 pt-3 border-t border-slate-200 dark:border-slate-800"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              <Link
                href="/"
                aria-current={isActive('/') ? 'page' : undefined}
                className={mobileLinkClass('/')}
                onClick={() => setIsOpen(false)}
              >
                <Gavel className="w-4 h-4" aria-hidden="true" />
                Browse Auctions
              </Link>

              {status === 'authenticated' && (
                <>
                  <Link
                    href="/dashboard"
                    aria-current={pathname === '/dashboard' ? 'page' : undefined}
                    className={
                      pathname === '/dashboard'
                        ? 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                        : 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }
                    onClick={() => setIsOpen(false)}
                  >
                    <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                    Dashboard
                  </Link>
                  <Link
                    href="/dashboard/claimed"
                    aria-current={isActive('/dashboard/claimed') ? 'page' : undefined}
                    className={mobileLinkClass('/dashboard/claimed')}
                    onClick={() => setIsOpen(false)}
                  >
                    <Gift className="w-4 h-4" aria-hidden="true" />
                    My Claimed Items
                  </Link>
                  {canCreateListing && (
                    <Link
                      href="/dashboard/listings"
                      aria-current={isActive('/dashboard/listings') ? 'page' : undefined}
                      className={mobileLinkClass('/dashboard/listings')}
                      onClick={() => setIsOpen(false)}
                    >
                      <List className="w-4 h-4" aria-hidden="true" />
                      My Listings
                    </Link>
                  )}
                  {isAdmin && (
                    <Link
                      href="/dashboard/admin"
                      aria-current={isActive('/dashboard/admin') ? 'page' : undefined}
                      className={mobileLinkClass('/dashboard/admin')}
                      onClick={() => setIsOpen(false)}
                    >
                      <Shield className="w-4 h-4" aria-hidden="true" />
                      Admin
                    </Link>
                  )}
                  <Link
                    href="/dashboard/settings"
                    aria-current={isActive('/dashboard/settings') ? 'page' : undefined}
                    className={mobileLinkClass('/dashboard/settings')}
                    onClick={() => setIsOpen(false)}
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                    Account Settings
                  </Link>
                  {canCreateListing && (
                    <Link
                      href="/items/new"
                      className="mt-2 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      List Item
                    </Link>
                  )}
                </>
              )}

              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-1">
                {status === 'authenticated' && session?.user ? (
                  <>
                    <div className="px-3.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      Signed in as{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-semibold">
                        {session.user.name || session.user.email}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        handleLogout();
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 rounded-lg transition-colors w-full text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      Logout
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link
                      href="/login"
                      className="px-4 py-2.5 text-center text-sm font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Login
                    </Link>
                    <Link
                      href="/register"
                      className="px-4 py-2.5 text-center text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                      onClick={() => setIsOpen(false)}
                    >
                      Register
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
