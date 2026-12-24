'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  AlertCircle,
  Package,
  Search,
  Shield,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import type {
  DashboardStats,
  UserListItem,
  RoleWithStats,
  PaginatedResponse,
} from '@/lib/rbac/types';

export default function AdminDashboard() {
  const router = useRouter();
  const toast = useToast();
  const { isAdmin, isLoading, hasPermission } = usePermissions();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [roles, setRoles] = useState<RoleWithStats[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: UserListItem;
    newRoleName: string;
  } | null>(null);
  const [isUpdatingRole, setIsUpdatingRole] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.push('/dashboard');
    }
  }, [isAdmin, isLoading, router]);

  const fetchSummary = useCallback(async () => {
    const [statsRes, rolesRes] = await Promise.all([
      fetch('/api/admin/dashboard/stats'),
      fetch('/api/admin/roles'),
    ]);
    if (!statsRes.ok || !rolesRes.ok) {
      throw new Error('Failed to fetch dashboard summary');
    }
    const statsData: DashboardStats = await statsRes.json();
    const rolesData: { roles: RoleWithStats[] } = await rolesRes.json();
    setStats(statsData);
    setRoles(rolesData.roles);
  }, []);

  const fetchUsers = useCallback(async () => {
    const userQuery = new URLSearchParams({
      page: String(pagination.page),
      limit: String(pagination.limit),
    });
    if (debouncedSearch) userQuery.set('search', debouncedSearch);
    if (roleFilter) userQuery.set('role', roleFilter);

    const usersRes = await fetch(`/api/admin/users?${userQuery.toString()}`);
    if (!usersRes.ok) {
      throw new Error('Failed to fetch users');
    }
    const usersData: PaginatedResponse<UserListItem> = await usersRes.json();
    setUsers(usersData.data);
    setPagination(usersData.pagination);
  }, [pagination.page, pagination.limit, debouncedSearch, roleFilter]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const run = async () => {
      try {
        await fetchSummary();
        if (active) setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unknown error');
        }
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [isAdmin, fetchSummary]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const run = async () => {
      setIsRefreshingUsers(true);
      try {
        await fetchUsers();
        if (active) setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unknown error');
        }
      } finally {
        if (active) {
          setInitialLoading(false);
          setIsRefreshingUsers(false);
        }
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [isAdmin, fetchUsers]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    setIsUpdatingRole(true);

    try {
      const { user, newRoleName } = pendingRoleChange;
      const res = await fetch(`/api/admin/users/${user.id}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleName: newRoleName }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to update role');
      }

      await Promise.all([fetchSummary(), fetchUsers()]);
      toast.success(`Updated ${user.name || user.email} to ${newRoleName}.`);
      setPendingRoleChange(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role');
    } finally {
      setIsUpdatingRole(false);
    }
  };

  if (isLoading) {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
      >
        <div
          role="status"
          aria-label="Loading admin dashboard"
          className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"
        />
      </main>
    );
  }

  if (!isAdmin) {
    return null;
  }

  const getRoleBadgeClass = (roleName: string) => {
    if (roleName === 'ADMIN') {
      return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30';
    }
    if (roleName === 'SELLER') {
      return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  };

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Admin Dashboard"
        subtitle="Manage users, role permissions, and marketplace metrics"
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl p-4 text-sm text-red-800 dark:text-red-300"
          >
            <AlertCircle
              className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Unable to load admin data</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Statistics Cards */}
        {stats && (
          <section
            aria-label="Marketplace statistics"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Users
                </span>
                <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Users className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {stats.totalUsers}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Listings
                </span>
                <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Package className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {stats.totalListings}
              </p>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {stats.activeListings} active now
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Purchases
                </span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {stats.totalPurchases}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Users by Role
                </span>
                <span className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <Shield className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="space-y-1.5">
                {Object.entries(stats.usersByRole).map(([roleName, count]) => (
                  <div key={roleName} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {roleName}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* User Management Section */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                User Management
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Search accounts and manage buyer, seller, or admin roles
              </p>
            </div>
            {isRefreshingUsers && !initialLoading && (
              <span
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-blue-600 dark:text-blue-400"
              >
                Updating...
              </span>
            )}
          </div>

          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <label htmlFor="admin-user-search" className="sr-only">
                Search users by email or name
              </label>
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-user-search"
                type="search"
                placeholder="Search by email or name..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="sm:w-52 shrink-0">
              <label htmlFor="admin-role-filter" className="sr-only">
                Filter users by role
              </label>
              <select
                id="admin-role-filter"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPagination((prev) => ({ ...prev, page: 1 }));
                }}
                className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="">All Roles</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.name}>
                    {role.name} ({role.userCount})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {initialLoading ? (
            <TableSkeleton rows={5} />
          ) : users.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No users found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Try clearing your search term or selecting a different role filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      User
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Email
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Role
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Listings
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Purchases
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Joined
                    </th>
                    <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Assign Role
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {users.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {user.image ? (
                            <Image
                              src={user.image}
                              alt={user.name || 'User'}
                              width={32}
                              height={32}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center shrink-0">
                              {(user.name?.[0] || user.email[0]).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {user.name || 'Anonymous'}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                        {user.email}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-semibold whitespace-nowrap ${getRoleBadgeClass(
                            user.role
                          )}`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 tabular-nums">
                        {user.listingCount}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 tabular-nums">
                        {user.purchaseCount}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400 text-xs whitespace-nowrap tabular-nums">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        {hasPermission('MANAGE_ROLES') && (
                          <select
                            aria-label={`Change role for ${user.name || user.email}`}
                            value={user.role}
                            onChange={(e) => {
                              const nextRole = e.target.value;
                              if (nextRole !== user.role) {
                                setPendingRoleChange({ user, newRoleName: nextRole });
                              }
                            }}
                            className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-medium focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none cursor-pointer"
                          >
                            {roles.map((role) => (
                              <option key={role.id} value={role.name}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
              {pagination.total === 0 ? (
                'Showing 0 of 0 users'
              ) : (
                <>
                  Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                  {pagination.total} users
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPagination((prev) => ({ ...prev, page: prev.page - 1 }))
                }
                disabled={pagination.page === 1}
                className="px-3.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() =>
                  setPagination((prev) => ({ ...prev, page: prev.page + 1 }))
                }
                disabled={pagination.page >= pagination.totalPages}
                className="px-3.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </section>

        {/* Recent Users */}
        {stats?.recentUsers && stats.recentUsers.length > 0 && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Recent Registrations
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {stats.recentUsers.map((user) => (
                <div
                  key={user.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {user.image ? (
                      <Image
                        src={user.image}
                        alt={user.name || 'User'}
                        width={36}
                        height={36}
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center shrink-0">
                        {(user.name?.[0] || user.email[0]).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {user.name || 'Anonymous'}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {user.email}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${getRoleBadgeClass(
                        user.role
                      )}`}
                    >
                      {user.role}
                    </span>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={pendingRoleChange !== null}
        title="Confirm role change?"
        description={
          pendingRoleChange
            ? `Change ${pendingRoleChange.user.name || pendingRoleChange.user.email} from ${pendingRoleChange.user.role} to ${pendingRoleChange.newRoleName}?`
            : ''
        }
        confirmLabel="Update Role"
        variant="primary"
        isLoading={isUpdatingRole}
        onConfirm={handleConfirmRoleChange}
        onCancel={() => setPendingRoleChange(null)}
      />
    </main>
  );
}
