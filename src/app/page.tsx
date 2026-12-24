import prisma from '@/lib/prisma';
import { Gavel, Gift, Clock } from 'lucide-react';
import { AuctionBrowser, type MarketplaceItem } from '@/components/AuctionBrowser';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const now = new Date();
  const items = await prisma.item.findMany({
    where: {
      endTime: {
        gt: now,
      },
      status: 'ACTIVE',
      buyerId: null,
    },
    include: {
      owner: {
        select: {
          name: true,
          email: true,
        },
      },
      bids: {
        select: {
          id: true,
        },
      },
      images: {
        select: {
          id: true,
          url: true,
          order: true,
        },
        orderBy: {
          order: 'asc',
        },
        take: 1,
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  const marketplaceItems: MarketplaceItem[] = items.map((item) => {
    const primaryImageUrl =
      item.images && item.images.length > 0 ? item.images[0].url : item.imageUrl || '';

    return {
      id: item.id,
      name: item.name,
      description: item.description,
      imageUrl: primaryImageUrl,
      currentPrice: item.currentPrice,
      startingPrice: item.startingPrice,
      buyItNowPrice: item.buyItNowPrice,
      listingType: item.listingType,
      status: item.status as MarketplaceItem['status'],
      endTime: item.endTime.toISOString(),
      createdAt: item.createdAt.toISOString(),
      bidCount: item.bids.length,
      ownerName: item.owner.name || 'Anonymous',
    };
  });

  const freeCount = marketplaceItems.filter(
    (item) => item.startingPrice === 0 && (!item.buyItNowPrice || item.buyItNowPrice === 0)
  ).length;
  const endingSoonCount = marketplaceItems.filter((item) => {
    const remaining = new Date(item.endTime).getTime() - now.getTime();
    return remaining > 0 && remaining < 24 * 60 * 60 * 1000;
  }).length;

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-blue-100 text-xs font-semibold mb-4">
                <Gavel className="w-3.5 h-3.5" aria-hidden="true" />
                Internal Equipment Marketplace
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
                Active Auctions
              </h1>
              <p className="mt-3 text-base sm:text-lg text-slate-200 max-w-2xl">
                Bid on obsolete junk that we need to get rid of.
              </p>
            </div>

            {marketplaceItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15">
                  <Gavel className="w-4 h-4 text-blue-300" aria-hidden="true" />
                  <span className="font-semibold">{marketplaceItems.length}</span>
                  <span className="text-slate-300">active</span>
                </div>
                {freeCount > 0 && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-100">
                    <Gift className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                    <span className="font-semibold">{freeCount}</span>
                    <span>free</span>
                  </div>
                )}
                {endingSoonCount > 0 && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-100">
                    <Clock className="w-4 h-4 text-amber-300" aria-hidden="true" />
                    <span className="font-semibold">{endingSoonCount}</span>
                    <span>ending &lt; 24h</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Auctions Browser */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <AuctionBrowser items={marketplaceItems} />
      </div>

      {/* Footer CTA */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1.5">
            Have items to sell?
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Then list it on ebay.com cause this is for our junk only
          </p>
        </div>
      </footer>
    </main>
  );
}
