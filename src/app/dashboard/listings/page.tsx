'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit,
  Eye,
  Package,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import { formatAuctionDateTime } from '@/lib/date-utils';

interface Item {
  id: string;
  name: string;
  description: string;
  startingPrice: number;
  currentPrice: number;
  buyItNowPrice: number | null;
  imageUrl: string | null;
  startTime: string;
  endTime: string;
  status: 'ACTIVE' | 'SOLD' | 'EXPIRED' | 'CANCELLED';
  listingType: 'AUCTION' | 'BUY_IT_NOW' | 'BOTH';
  bids: Array<{ id: string }>;
  images: Array<{ id: string; url: string; order: number }>;
  buyer?: {
    id: string;
    name: string | null;
    email: string;
  };
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load listings');
  return res.json();
};

const getPrimaryImageUrl = (item: Item): string | null => {
  if (item.images && item.images.length > 0) {
    return item.images[0].url;
  }
  return item.imageUrl;
};

const emptySubscribe = () => () => {};

export default function MyListingsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const toast = useToast();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [pendingAction, setPendingAction] = useState<{
    type: 'cancel' | 'delete';
    item: Item;
  } | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  const { data: items, error, mutate } = useSWR<Item[]>(
    session?.user?.id ? `/api/items?ownerId=${session.user.id}` : null,
    fetcher
  );

  if (!isMounted || status === 'loading' || status === 'unauthenticated') {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
      >
        <div
          role="status"
          aria-label="Loading"
          className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"
        />
      </main>
    );
  }

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setIsMutating(true);
    const { type, item } = pendingAction;

    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: type === 'delete' ? 'DELETE' : 'PATCH',
      });

      if (res.ok) {
        toast.success(
          type === 'delete'
            ? `"${item.name}" deleted permanently.`
            : `"${item.name}" has been cancelled.`
        );
        setPendingAction(null);
        await mutate();
      } else {
        const errorData = await res.json();
        toast.error(errorData.error || `Failed to ${type} listing.`);
      }
    } catch (err) {
      console.error(err);
      toast.error(`An error occurred while trying to ${type} this listing.`);
    } finally {
      setIsMutating(false);
    }
  };

  const activeListings = items?.filter((item) => item.status === 'ACTIVE') || [];
  const inactiveListings = items?.filter((item) => item.status !== 'ACTIVE') || [];

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="My Listings"
        subtitle="Manage your active auctions and review past sales"
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-3 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-300 px-4 py-3.5 rounded-xl mb-6 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            Failed to load your listings. Please refresh the page and try again.
          </div>
        )}

        {!items && !error && <CardGridSkeleton count={3} />}

        {items && items.length === 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-12 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
              <Package className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              No Listings Yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 max-w-sm mx-auto">
              Start by creating your first auction, Buy-It-Now listing, or free equipment giveaway.
            </p>
            <Link
              href="/items/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create Listing
            </Link>
          </div>
        )}

        {items && items.length > 0 && (
          <div className="space-y-10">
            {/* Active Listings */}
            <section>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
                Active Listings ({activeListings.length})
              </h2>
              {activeListings.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  You have no active listings right now.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {activeListings.map((item) => {
                    const primaryImageUrl = getPrimaryImageUrl(item);
                    const canDeleteItem = item.bids.length === 0;
                    return (
                      <article
                        key={item.id}
                        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-slate-100 dark:bg-slate-800 relative">
                          {primaryImageUrl ? (
                            <Image
                              src={primaryImageUrl}
                              alt={item.name}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400 dark:text-slate-500">
                              <Package className="w-10 h-10" aria-hidden="true" />
                            </div>
                          )}
                          <div className="absolute top-3 right-3">
                            <StatusBadge status={item.status} />
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col">
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1 truncate">
                            {item.name}
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4 line-clamp-2">
                            {item.description}
                          </p>

                          <div className="grid grid-cols-2 gap-3 mb-3 text-sm pt-3 border-t border-slate-100 dark:border-slate-800">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Current Price
                              </p>
                              <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                {item.currentPrice === 0 && item.startingPrice === 0 ? (
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    FREE
                                  </span>
                                ) : (
                                  `$${item.currentPrice.toFixed(2)}`
                                )}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">Bids</p>
                              <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                {item.bids.length}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-4">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Ends {formatAuctionDateTime(item.endTime)}</span>
                          </div>

                          <div className="mt-auto flex items-center gap-2">
                            <Link
                              href={`/item/${item.id}`}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              View
                            </Link>
                            <Link
                              href={`/items/${item.id}/edit`}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                            >
                              <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => setPendingAction({ type: 'cancel', item })}
                              aria-label={`Cancel listing ${item.name}`}
                              title="Cancel listing"
                              className="inline-flex items-center justify-center w-9 h-9 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              <XCircle className="w-4 h-4" aria-hidden="true" />
                            </button>
                            {canDeleteItem && (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ type: 'delete', item })}
                                aria-label={`Delete listing ${item.name}`}
                                title="Delete listing"
                                className="inline-flex items-center justify-center w-9 h-9 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Past Listings */}
            {inactiveListings.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
                  Past Listings ({inactiveListings.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {inactiveListings.map((item) => {
                    const primaryImageUrl = getPrimaryImageUrl(item);
                    return (
                      <article
                        key={item.id}
                        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-slate-100 dark:bg-slate-800 relative opacity-90">
                          {primaryImageUrl ? (
                            <Image
                              src={primaryImageUrl}
                              alt={item.name}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400 dark:text-slate-500">
                              <Package className="w-10 h-10" aria-hidden="true" />
                            </div>
                          )}
                          <div className="absolute top-3 right-3">
                            <StatusBadge status={item.status} />
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col">
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1 truncate">
                            {item.name}
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4 line-clamp-2">
                            {item.description}
                          </p>

                          <div className="grid grid-cols-2 gap-3 mb-4 text-sm pt-3 border-t border-slate-100 dark:border-slate-800">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Final Price
                              </p>
                              <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                ${item.currentPrice.toFixed(2)}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {item.status === 'SOLD' ? 'Buyer' : 'Bids'}
                              </p>
                              {item.status === 'SOLD' && item.buyer ? (
                                <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {item.buyer.name || 'Anonymous'}
                                </p>
                              ) : (
                                <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                  {item.bids.length}
                                </p>
                              )}
                            </div>
                          </div>

                          {item.status === 'SOLD' && item.buyer && (
                            <div className="mb-4 px-3 py-2 bg-emerald-50 dark:bg-emerald-500/15 rounded-lg border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                              <CheckCircle2
                                className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                Sold to {item.buyer.name || 'Anonymous Buyer'}
                              </span>
                            </div>
                          )}

                          <Link
                            href={`/item/${item.id}`}
                            className="mt-auto w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View Details
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingAction !== null}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete listing permanently?'
            : 'Cancel this listing?'
        }
        description={
          pendingAction?.type === 'delete'
            ? `Permanently delete "${pendingAction.item.name}"? This action cannot be undone.`
            : `Cancel "${pendingAction?.item.name}"? It will no longer accept bids or claims.`
        }
        confirmLabel={pendingAction?.type === 'delete' ? 'Delete Listing' : 'Cancel Listing'}
        variant="danger"
        isLoading={isMutating}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </main>
  );
}
