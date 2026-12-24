'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CheckCircle2, Package, RotateCcw, Search } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { CardGridSkeleton } from '@/components/ui/Skeleton';

interface ClaimedItem {
  id: string;
  name: string;
  description: string;
  currentPrice: number;
  buyItNowPrice: number | null;
  status: string;
  images: Array<{ id: string; url: string; order: number }>;
  createdAt: string;
  owner?: {
    id: string;
    name: string | null;
    email: string;
  };
}

const emptySubscribe = () => () => {};

export default function ClaimedItemsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<ClaimedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const loadClaimedItems = async () => {
      try {
        const response = await fetch(`/api/items?buyerId=${userId}`);
        if (response.ok && active) {
          const data = await response.json();
          setItems(data);
        }
      } catch (error) {
        console.error('Failed to fetch claimed items:', error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadClaimedItems();
    return () => {
      active = false;
    };
  }, [userId]);

  const filteredItems = items.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase())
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

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="My Claimed Items"
        subtitle="Items you have claimed or purchased on FreeBay"
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {items.length > 0 && (
          <div className="mb-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
            <div className="relative">
              <label htmlFor="claimed-search" className="sr-only">
                Search claimed items
              </label>
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="claimed-search"
                type="search"
                placeholder="Search your claimed items..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>
          </div>
        )}

        {loading ? (
          <CardGridSkeleton count={3} />
        ) : items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-12 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
              <Package className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              No Claimed Items Yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 max-w-sm mx-auto">
              Start exploring active auctions and free items in the marketplace!
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold py-2.5 px-6 rounded-lg transition-colors"
            >
              Browse Items
            </Link>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-10 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
              No items match &ldquo;{searchTerm}&rdquo;
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              Try a different keyword or clear your search filter.
            </p>
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Clear search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <Link
                key={item.id}
                href={`/item/${item.id}`}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/60 transition-all overflow-hidden group flex flex-col"
              >
                <div className="relative aspect-video bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  {item.images && item.images.length > 0 ? (
                    <Image
                      src={item.images[0].url}
                      alt={item.name}
                      fill
                      className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                      <Package className="w-10 h-10" aria-hidden="true" />
                    </div>
                  )}
                  <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-emerald-600 text-white px-2.5 py-1 rounded-full text-xs font-semibold shadow-xs">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Claimed
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {item.name}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-400 text-sm mb-3 line-clamp-2">
                    {item.description}
                  </p>

                  {item.owner && (
                    <div className="mb-3 px-3 py-2 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200/80 dark:border-slate-700/80">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Seller:{' '}
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.owner.name || 'Anonymous Seller'}
                        </span>
                      </p>
                    </div>
                  )}

                  <div className="mt-auto flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Price</p>
                      <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {item.buyItNowPrice === 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">FREE</span>
                        ) : (
                          `$${(item.buyItNowPrice ?? item.currentPrice ?? 0).toFixed(2)}`
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 dark:text-slate-400">Listed</p>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
