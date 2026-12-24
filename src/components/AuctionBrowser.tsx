'use client';

import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Inbox, RotateCcw } from 'lucide-react';
import { AuctionItemCard, type AuctionItemCardProps } from '@/components/AuctionItemCard';
import { useNow } from '@/hooks/useNow';

type FilterType = 'ALL' | 'FREE' | 'AUCTION' | 'BUY_IT_NOW' | 'ENDING_SOON';
type SortType = 'ENDING_SOONEST' | 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC' | 'MOST_BIDS';

export interface MarketplaceItem extends AuctionItemCardProps {
  createdAt: string;
}

interface AuctionBrowserProps {
  items: MarketplaceItem[];
}

const FILTERS: Array<{ id: FilterType; label: string }> = [
  { id: 'ALL', label: 'All Items' },
  { id: 'FREE', label: 'Free Items' },
  { id: 'BUY_IT_NOW', label: 'Buy It Now' },
  { id: 'AUCTION', label: 'Auctions' },
  { id: 'ENDING_SOON', label: 'Ending < 24h' },
];

export function AuctionBrowser({ items }: AuctionBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('ALL');
  const [sortBy, setSortBy] = useState<SortType>('ENDING_SOONEST');
  const nowMs = useNow();

  const filteredAndSorted = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    const filtered = items.filter((item) => {
      if (query) {
        const matchesQuery =
          item.name.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query) ||
          item.ownerName.toLowerCase().includes(query);
        if (!matchesQuery) return false;
      }

      const isFree =
        item.startingPrice === 0 &&
        (item.buyItNowPrice === null ||
          item.buyItNowPrice === undefined ||
          item.buyItNowPrice === 0);

      switch (activeFilter) {
        case 'FREE':
          return isFree;
        case 'BUY_IT_NOW':
          return !isFree && (item.listingType === 'BUY_IT_NOW' || item.listingType === 'BOTH');
        case 'AUCTION':
          return (
            !isFree &&
            (item.listingType === 'AUCTION' || item.listingType === 'BOTH' || !item.listingType)
          );
        case 'ENDING_SOON': {
          if (nowMs === null) return true;
          const remaining = new Date(item.endTime).getTime() - nowMs;
          return remaining > 0 && remaining < twentyFourHoursMs;
        }
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'ENDING_SOONEST':
          return new Date(a.endTime).getTime() - new Date(b.endTime).getTime();
        case 'NEWEST':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'PRICE_ASC':
          return a.currentPrice - b.currentPrice;
        case 'PRICE_DESC':
          return b.currentPrice - a.currentPrice;
        case 'MOST_BIDS':
          return b.bidCount - a.bidCount;
        default:
          return 0;
      }
    });
  }, [items, searchQuery, activeFilter, sortBy, nowMs]);

  const hasActiveFilters = searchQuery.trim().length > 0 || activeFilter !== 'ALL';

  if (items.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-xs">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-2xl mb-4">
          <Inbox className="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
          No Active Auctions
        </h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Check back soon for new computer equipment and office surplus listings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Discovery Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="marketplace-search" className="sr-only">
              Search active auctions
            </label>
            <Search
              className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="marketplace-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items, specs, or sellers..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal
              className="w-4 h-4 text-slate-500 dark:text-slate-400 hidden sm:block"
              aria-hidden="true"
            />
            <label htmlFor="marketplace-sort" className="sr-only">
              Sort auctions by
            </label>
            <select
              id="marketplace-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortType)}
              className="w-full sm:w-auto px-3.5 py-2.5 text-sm font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              <option value="ENDING_SOONEST">Sort: Ending Soonest</option>
              <option value="NEWEST">Sort: Newest Listed</option>
              <option value="PRICE_ASC">Sort: Price Low to High</option>
              <option value="PRICE_DESC">Sort: Price High to Low</option>
              <option value="MOST_BIDS">Sort: Most Bids</option>
            </select>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter listings">
            {FILTERS.map((filter) => {
              const active = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setActiveFilter(filter.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/15'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <p
            className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums"
            role="status"
            aria-live="polite"
          >
            Showing {filteredAndSorted.length} of {items.length}{' '}
            {items.length === 1 ? 'listing' : 'listings'}
          </p>
        </div>
      </div>

      {/* Results Grid */}
      {filteredAndSorted.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center shadow-xs">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            No matching listings found
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            Try adjusting your search keywords or clearing your active filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveFilter('ALL');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAndSorted.map((item) => (
            <AuctionItemCard
              key={item.id}
              id={item.id}
              name={item.name}
              description={item.description}
              imageUrl={item.imageUrl}
              currentPrice={item.currentPrice}
              startingPrice={item.startingPrice}
              endTime={item.endTime}
              bidCount={item.bidCount}
              ownerName={item.ownerName}
              buyItNowPrice={item.buyItNowPrice}
              listingType={item.listingType}
              status={item.status}
            />
          ))}
        </div>
      )}
    </div>
  );
}
