'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Gavel, Info, LogIn } from 'lucide-react';

interface BiddingPanelProps {
  currentPrice: number;
  startingPrice: number;
  itemId: string;
  isAuthenticated: boolean;
  onBidPlaced?: () => void;
  auctionEnded?: boolean;
}

export function BiddingPanel({
  currentPrice,
  startingPrice,
  itemId,
  isAuthenticated,
  onBidPlaced,
  auctionEnded = false,
}: BiddingPanelProps) {
  const [bidAmount, setBidAmount] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState(false);

  const minBidAmount =
    startingPrice === 0
      ? Math.max(currentPrice + 0.01, 0.01)
      : Math.max(currentPrice + 0.01, startingPrice);

  const suggestedBids = [
    Math.round((minBidAmount + 5) * 100) / 100,
    Math.round((minBidAmount + 25) * 100) / 100,
    Math.round((minBidAmount + 50) * 100) / 100,
  ];

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (!isAuthenticated) {
      setError('Please sign in to place a bid.');
      return;
    }

    const amount = parseFloat(bidAmount);

    if (Number.isNaN(amount) || amount < minBidAmount) {
      setError(`Bid must be at least $${minBidAmount.toFixed(2)}.`);
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch(`/api/items/${itemId}/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to place bid');
      }

      setSuccess(true);
      setBidAmount('');
      onBidPlaced?.();

      window.setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place bid');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestedBid = (amount: number) => {
    setBidAmount(amount.toFixed(2));
    setError('');
  };

  if (auctionEnded) {
    return (
      <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 text-center shadow-xs">
        <h2 className="text-lg font-bold mb-1.5">Auction Ended</h2>
        <p className="text-sm text-slate-300">
          This auction is no longer accepting bids.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
      {/* Price Display */}
      <div className="mb-5 pb-5 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
          Current Price
        </p>
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {currentPrice === 0 && startingPrice === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400">FREE</span>
            ) : (
              `$${currentPrice.toFixed(2)}`
            )}
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            Starting:{' '}
            {startingPrice === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">FREE</span>
            ) : (
              `$${startingPrice.toFixed(2)}`
            )}
          </span>
        </div>
      </div>

      {!isAuthenticated ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Sign in with your FreeBay account to place a bid on this item.
          </p>
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Sign In to Place Bid
          </Link>
        </div>
      ) : (
        <form onSubmit={handlePlaceBid} className="space-y-4" noValidate>
          {/* Bid Input */}
          <div>
            <label
              htmlFor="bid-amount"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Your Bid{' '}
              <span className="font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                (Min ${minBidAmount.toFixed(2)})
              </span>
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 font-semibold"
              >
                $
              </span>
              <input
                id="bid-amount"
                name="bidAmount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={minBidAmount}
                value={bidAmount}
                onChange={(e) => {
                  setBidAmount(e.target.value);
                  setError('');
                }}
                placeholder={minBidAmount.toFixed(2)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'bid-error' : undefined}
                className="w-full pl-8 pr-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors text-lg font-semibold tabular-nums disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:cursor-not-allowed"
                disabled={isLoading}
                required
              />
            </div>
          </div>

          {/* Suggested Bids */}
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">
              Quick Bid
            </p>
            <div className="grid grid-cols-3 gap-2">
              {suggestedBids.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => handleSuggestedBid(amount)}
                  className="px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors tabular-nums cursor-pointer disabled:opacity-50"
                  disabled={isLoading}
                >
                  ${amount.toFixed(2)}
                </button>
              ))}
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div
              id="bid-error"
              role="alert"
              className="flex items-start gap-2.5 p-3 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg"
            >
              <AlertCircle
                className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-sm text-red-800 dark:text-red-300 font-medium">{error}</p>
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2.5 p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg"
            >
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-sm text-emerald-800 dark:text-emerald-300 font-medium">
                Bid placed successfully!
              </p>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            aria-label="Place bid on this item"
            className="w-full py-3 px-4 rounded-lg font-semibold text-base bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <span
                  aria-hidden="true"
                  className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"
                />
                Placing Bid...
              </>
            ) : (
              <>
                <Gavel className="w-4 h-4" aria-hidden="true" />
                Place Bid
              </>
            )}
          </button>
        </form>
      )}

      {/* Info Box */}
      <div className="mt-5 p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Bids are final and binding. Place your bid early to secure your spot before the auction ends.
        </p>
      </div>
    </div>
  );
}
