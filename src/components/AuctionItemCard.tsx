'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Clock, Gift, ShoppingBag, TrendingUp, Users, Gavel } from 'lucide-react';
import { getTimeRemainingInfo } from '@/lib/date-utils';
import { useNow } from '@/hooks/useNow';

export interface AuctionItemCardProps {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  currentPrice: number;
  startingPrice: number;
  endTime: string;
  bidCount: number;
  ownerName: string;
  buyItNowPrice?: number | null;
  listingType?: string;
  status?: 'ACTIVE' | 'SOLD' | 'EXPIRED' | 'CANCELLED';
}

export function AuctionItemCard({
  id,
  name,
  description,
  imageUrl,
  currentPrice,
  startingPrice,
  endTime,
  bidCount,
  ownerName,
  buyItNowPrice,
  listingType,
  status,
}: AuctionItemCardProps) {
  const nowMs = useNow();
  const timeInfo = nowMs !== null ? getTimeRemainingInfo(endTime, nowMs) : null;

  const isFreeItem =
    startingPrice === 0 &&
    (buyItNowPrice === null || buyItNowPrice === undefined || buyItNowPrice === 0);
  const hasPaidBuyNow =
    !isFreeItem &&
    (listingType === 'BUY_IT_NOW' || listingType === 'BOTH') &&
    typeof buyItNowPrice === 'number' &&
    buyItNowPrice > 0;
  const isBuyNowOnly = listingType === 'BUY_IT_NOW';

  const priceIncrease = currentPrice - startingPrice;
  const percentIncrease = startingPrice > 0 ? (priceIncrease / startingPrice) * 100 : 0;

  const ctaLabel = isFreeItem
    ? 'Claim Free Item'
    : isBuyNowOnly
    ? 'Buy It Now'
    : listingType === 'BOTH'
    ? 'Bid or Buy Now'
    : 'Place Bid';

  return (
    <Link
      href={`/item/${id}`}
      className="group h-full flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/60 transition-all duration-200 overflow-hidden"
    >
      {/* Image Container */}
      <div className="relative overflow-hidden bg-slate-100 dark:bg-slate-800 aspect-video">
        <Image
          src={imageUrl || '/placeholder.svg'}
          alt={name}
          fill
          className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />

        {status === 'CANCELLED' && (
          <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center backdrop-blur-[2px]">
            <span className="bg-red-600 text-white px-4 py-1.5 rounded-lg font-bold text-sm tracking-wide uppercase shadow-sm">
              Cancelled
            </span>
          </div>
        )}

        {isFreeItem ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-bold tracking-wide shadow-xs whitespace-nowrap">
            <Gift className="w-3.5 h-3.5" aria-hidden="true" />
            FREE
          </span>
        ) : percentIncrease > 0 ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/95 text-white text-xs font-semibold shadow-xs whitespace-nowrap tabular-nums">
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />+
            {percentIncrease.toFixed(0)}%
          </span>
        ) : null}

        {timeInfo && (
          <span
            className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-white shadow-xs whitespace-nowrap tabular-nums ${
              timeInfo.isEnded
                ? 'bg-slate-800/90'
                : timeInfo.isCritical
                ? 'bg-red-600/95'
                : timeInfo.isUrgent
                ? 'bg-amber-600/95'
                : 'bg-slate-900/80'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            {timeInfo.label}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 p-4 flex flex-col">
        <div className="mb-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
            {name}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
            {description}
          </p>
        </div>

        {/* Pricing Block */}
        <div className="mt-auto space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isFreeItem ? 'Price' : isBuyNowOnly ? 'Buy It Now' : 'Current Bid'}
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums leading-tight">
                {isFreeItem ? (
                  <span className="text-emerald-600 dark:text-emerald-400">FREE</span>
                ) : isBuyNowOnly && hasPaidBuyNow ? (
                  `$${buyItNowPrice.toFixed(2)}`
                ) : (
                  `$${currentPrice.toFixed(2)}`
                )}
              </p>
            </div>

            {hasPaidBuyNow && !isBuyNowOnly && (
              <div className="text-right">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Buy Now
                </p>
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  ${buyItNowPrice.toFixed(2)}
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="truncate max-w-[60%]">
              Seller:{' '}
              <strong className="font-medium text-slate-800 dark:text-slate-200">
                {ownerName}
              </strong>
            </span>
            {!isBuyNowOnly && !isFreeItem ? (
              <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                {bidCount} {bidCount === 1 ? 'bid' : 'bids'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium shrink-0">
                {isFreeItem ? 'Instant claim' : 'Fixed price'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer Visual CTA */}
      <div className="px-4 pb-4">
        <span
          className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors ${
            isFreeItem
              ? 'bg-emerald-600 group-hover:bg-emerald-700 text-white'
              : 'bg-blue-600 group-hover:bg-blue-700 text-white'
          }`}
        >
          {isFreeItem ? (
            <Gift className="w-4 h-4" aria-hidden="true" />
          ) : isBuyNowOnly ? (
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Gavel className="w-4 h-4" aria-hidden="true" />
          )}
          {ctaLabel}
        </span>
      </div>
    </Link>
  );
}
