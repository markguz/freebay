'use client';

import { useSession } from 'next-auth/react';
import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit,
  Gift,
  Share2,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { BiddingPanel } from '@/components/BiddingPanel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ItemDetailSkeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ExtendAuctionModal } from '@/components/ui/ExtendAuctionModal';
import { useToast } from '@/components/ui/ToastProvider';
import { formatAuctionDateTime, getTimeRemainingInfo } from '@/lib/date-utils';
import { useNow } from '@/hooks/useNow';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

interface BidRecord {
  id: string;
  amount: number;
  createdAt: string;
  bidder: {
    name: string | null;
  };
}

interface ItemDetail {
  id: string;
  name: string;
  description: string;
  startingPrice: number;
  currentPrice: number;
  buyItNowPrice: number | null;
  imageUrl: string | null;
  endTime: string;
  status: 'ACTIVE' | 'SOLD' | 'EXPIRED' | 'CANCELLED';
  listingType: 'AUCTION' | 'BUY_IT_NOW' | 'BOTH';
  ownerId: string;
  owner: {
    name: string | null;
    email?: string;
  };
  buyer?: {
    name: string | null;
    email?: string;
  } | null;
  bids: BidRecord[];
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
};

function isValidImageUrl(url: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;

  try {
    const parsedUrl = new URL(url);
    return ['http:', 'https:'].includes(parsedUrl.protocol);
  } catch {
    return false;
  }
}

export default function ItemPage({ params }: Props) {
  const { id } = use(params);
  const { data: item, error, mutate, isLoading } = useSWR<ItemDetail>(
    `/api/items/${id}`,
    fetcher,
    {
      refreshInterval: 15_000,
      revalidateOnFocus: true,
    }
  );
  const { data: images } = useSWR<{ images?: Array<{ id: string; url: string; order: number }> }>(
    `/api/items/${id}/images`,
    fetcher
  );
  const { data: session, status } = useSession();
  const router = useRouter();
  const toast = useToast();

  const [isLoadingPurchase, setIsLoadingPurchase] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const nowMs = useNow();

  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [isMutating, setIsMutating] = useState(false);

  if (error) {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 dark:bg-red-500/15 border border-red-100 dark:border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-400 mb-4">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Listing Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            This item couldn&apos;t be found or no longer exists.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Auctions
          </Link>
        </div>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Auctions
            </Link>
          </div>
        </div>
        <ItemDetailSkeleton />
      </main>
    );
  }

  if (!item) return null;

  const timeInfo = nowMs !== null ? getTimeRemainingInfo(item.endTime, nowMs) : null;
  const auctionEnded = timeInfo ? timeInfo.isEnded : false;

  const itemImages = images?.images || [];
  const allImages =
    itemImages.length > 0
      ? itemImages
      : item.imageUrl
      ? [{ id: 'primary', url: item.imageUrl, order: 0 }]
      : [{ id: 'placeholder', url: '/placeholder.svg', order: 0 }];

  const safeIndex = Math.min(selectedImageIndex, allImages.length - 1);
  const currentImage = allImages[safeIndex]?.url || '/placeholder.svg';
  const imageUrl = isValidImageUrl(currentImage) ? currentImage : '/placeholder.svg';

  const isFreeItem =
    item.startingPrice === 0 && (item.buyItNowPrice === 0 || item.buyItNowPrice === null);
  const isBuyNowOnly = item.listingType === 'BUY_IT_NOW';
  const isListingActive = item.status === 'ACTIVE' && !auctionEnded;

  const isOwner = session?.user?.id === item.ownerId;
  const isAdmin = session?.user?.role === 'ADMIN';
  const canManage = isOwner || isAdmin;
  const canEdit = canManage && item.status === 'ACTIVE';
  const canCancel = canManage && item.status === 'ACTIVE';
  const canExtend = canManage && item.status === 'ACTIVE';
  const canDelete =
    (isOwner && item.status === 'ACTIVE' && (item.bids?.length ?? 0) === 0) ||
    (isAdmin && item.status !== 'SOLD');

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast.success('Listing link copied to clipboard.');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error('Unable to copy link to clipboard.');
    }
  };

  const handleBuyNow = async () => {
    if (!session?.user?.id) {
      router.push('/login');
      return;
    }

    setIsLoadingPurchase(true);
    try {
      const res = await fetch(`/api/items/${id}/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        toast.success(
          isFreeItem
            ? 'Free item claimed! Redirecting to your claimed items.'
            : 'Purchase completed! Redirecting to your claimed items.'
        );
        router.push('/dashboard/claimed');
      } else {
        const errorData = await res.json();
        toast.error(errorData.error || 'Could not complete purchase.');
      }
    } catch (err) {
      console.error(err);
      toast.error('An unexpected error occurred during claim.');
    } finally {
      setIsLoadingPurchase(false);
    }
  };

  const handleCancelConfirm = async () => {
    setIsMutating(true);
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: 'PATCH',
      });

      if (res.ok) {
        toast.success('Listing cancelled.');
        setShowCancelDialog(false);
        await mutate();
      } else {
        const errorData = await res.json();
        toast.error(errorData.error || 'Failed to cancel listing.');
      }
    } catch (err) {
      console.error(err);
      toast.error('An error occurred while cancelling.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleExtendConfirm = async (newEndTimeIso: string) => {
    setIsMutating(true);
    try {
      const res = await fetch(`/api/items/${id}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newEndTime: newEndTimeIso }),
      });

      if (res.ok) {
        toast.success('Auction end time extended.');
        setShowExtendModal(false);
        await mutate();
      } else {
        const errorData = await res.json();
        toast.error(errorData.error || 'Failed to extend auction.');
      }
    } catch (err) {
      console.error(err);
      toast.error('An error occurred while extending.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsMutating(true);
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        toast.success('Listing permanently deleted.');
        setShowDeleteDialog(false);
        router.push('/dashboard/listings');
      } else {
        const errorData = await res.json();
        toast.error(errorData.error || 'Failed to delete listing.');
      }
    } catch (err) {
      console.error(err);
      toast.error('An error occurred while deleting.');
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Breadcrumb Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Auctions
          </Link>
          <div className="flex items-center gap-2.5">
            <StatusBadge status={isFreeItem && item.status === 'ACTIVE' ? 'FREE' : item.status} />
            {timeInfo && item.status === 'ACTIVE' && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                  timeInfo.isEnded
                    ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    : timeInfo.isCritical
                    ? 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                    : timeInfo.isUrgent
                    ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {timeInfo.label}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {item.status === 'CANCELLED' && !isOwner && (
          <div
            role="alert"
            className="mb-8 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-2xl p-5 flex items-start gap-4"
          >
            <XCircle className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-red-900 dark:text-red-200">
                This Auction Has Been Cancelled
              </h2>
              <p className="text-sm text-red-700 dark:text-red-300 mt-0.5">
                This listing is no longer available. The seller has cancelled this auction.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Left Column: Gallery & Details */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="relative aspect-video bg-slate-100 dark:bg-slate-800">
                <Image
                  src={imageUrl}
                  alt={item.name}
                  fill
                  priority
                  className="object-cover"
                />

                {allImages.length > 1 && (
                  <div className="absolute bottom-3 right-3 bg-slate-900/80 text-white px-3 py-1 rounded-full text-xs font-semibold tabular-nums">
                    {safeIndex + 1} / {allImages.length}
                  </div>
                )}
              </div>

              {allImages.length > 1 && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {allImages.map((img, index) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setSelectedImageIndex(index)}
                        aria-label={`View image ${index + 1} of ${allImages.length}`}
                        aria-current={index === safeIndex ? 'true' : undefined}
                        className={`shrink-0 w-18 h-18 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          index === safeIndex
                            ? 'border-blue-600 ring-2 ring-blue-200 dark:ring-blue-500/30'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <Image
                          src={isValidImageUrl(img.url) ? img.url : '/placeholder.svg'}
                          alt={`${item.name} thumbnail ${index + 1}`}
                          width={72}
                          height={72}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Item Information Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-3">
                  {item.name}
                </h1>
                <p className="text-slate-600 dark:text-slate-300 text-base leading-relaxed whitespace-pre-line">
                  {item.description}
                </p>
              </div>

              {/* Auction Metadata */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
                  Auction Details
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Starting Price
                    </dt>
                    <dd className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {item.startingPrice === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">$0.00 (Free)</span>
                      ) : (
                        `$${item.startingPrice.toFixed(2)}`
                      )}
                    </dd>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Auction Ends
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {formatAuctionDateTime(item.endTime)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Seller & Buyer Info */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                    Seller
                  </h2>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0">
                      {(item.owner.name?.[0] || '?').toUpperCase()}
                    </div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.owner.name || 'Anonymous Seller'}
                    </p>
                  </div>
                </div>

                {item.status === 'SOLD' && item.buyer && (
                  <div>
                    <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                      Claimed / Purchased By
                    </h2>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-emerald-600 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0">
                        {(item.buyer.name?.[0] || '?').toUpperCase()}
                      </div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.buyer.name || 'Anonymous Buyer'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Bid History */}
              {!isFreeItem && !isBuyNowOnly && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Bid History ({item.bids.length})
                    </h2>
                    {isListingActive && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                        Auto-refreshing
                      </span>
                    )}
                  </div>
                  {item.bids.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                      No bids yet. Be the first to bid!
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {item.bids.map((bid, index) => (
                        <div
                          key={bid.id}
                          data-testid="bid-item"
                          className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                            index === 0
                              ? 'bg-blue-50/70 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/80'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                ${bid.amount.toFixed(2)}
                              </p>
                              {index === 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold">
                                  Highest
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                              by {bid.bidder.name || 'Anonymous'}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                            {formatAuctionDateTime(bid.createdAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Sticky Action / Management Panel */}
          <div className="lg:col-span-1">
            <div className="lg:sticky lg:top-24 space-y-4">
              {canManage ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6">
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Manage Listing
                    </h2>
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-6">
                    <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                        Current Price
                      </p>
                      <p className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        ${item.currentPrice.toFixed(2)}
                      </p>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                        Total Bids
                      </p>
                      <p className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {item.bids.length}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {canEdit && (
                      <Link
                        href={`/items/${id}/edit`}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
                      >
                        <Edit className="w-4 h-4" aria-hidden="true" />
                        Edit Listing
                      </Link>
                    )}

                    {canExtend && (
                      <button
                        type="button"
                        onClick={() => setShowExtendModal(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                      >
                        <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        Extend Auction
                      </button>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setShowCancelDialog(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        Cancel Listing
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setShowDeleteDialog(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-500/15 text-red-600 dark:text-red-400 border border-slate-200 dark:border-slate-700 hover:border-red-200 dark:hover:border-red-500/30 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Delete Listing
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {item.status === 'SOLD' ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-500/30 p-6 shadow-xs text-center space-y-2">
                      <div className="w-11 h-11 mx-auto rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                        <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        Item Claimed / Sold
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        This item is no longer available for bidding or purchase.
                      </p>
                    </div>
                  ) : item.status === 'CANCELLED' ? (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 dark:border-red-500/30 p-6 shadow-xs text-center space-y-2">
                      <div className="w-11 h-11 mx-auto rounded-full bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center">
                        <XCircle className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        Listing Cancelled
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        The seller has cancelled this listing.
                      </p>
                    </div>
                  ) : !isListingActive ? (
                    <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 text-center shadow-xs">
                      <h2 className="text-lg font-bold mb-1.5">Auction Ended</h2>
                      <p className="text-sm text-slate-300">
                        This listing has expired and is no longer accepting bids or claims.
                      </p>
                    </div>
                  ) : (
                    <>
                      {(item.listingType === 'BUY_IT_NOW' || item.listingType === 'BOTH') && (
                        <>
                          {isFreeItem ? (
                            <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-6 shadow-xs">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold mb-3">
                                <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                                FREE ITEM
                              </div>
                              <h2 className="text-xl font-bold text-emerald-950 dark:text-emerald-100 mb-1.5">
                                Claim This Free Item
                              </h2>
                              <p className="text-sm text-emerald-800 dark:text-emerald-200/90 mb-5">
                                This item is completely free. The first person to claim it gets it immediately.
                              </p>
                              <button
                                type="button"
                                onClick={handleBuyNow}
                                disabled={isLoadingPurchase}
                                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-semibold py-3 px-4 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Gift className="w-4 h-4" aria-hidden="true" />
                                {isLoadingPurchase ? 'Claiming...' : 'Claim Free Item'}
                              </button>
                            </div>
                          ) : item.buyItNowPrice ? (
                            <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-6 shadow-xs">
                              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 mb-1">
                                Buy It Now
                              </p>
                              <p className="text-3xl font-bold text-emerald-950 dark:text-emerald-100 tabular-nums mb-2">
                                ${item.buyItNowPrice.toFixed(2)}
                              </p>
                              <p className="text-sm text-emerald-800 dark:text-emerald-200/90 mb-5">
                                Skip the auction and purchase this item immediately.
                              </p>
                              <button
                                type="button"
                                onClick={handleBuyNow}
                                disabled={isLoadingPurchase}
                                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white font-semibold py-3 px-4 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                                {isLoadingPurchase ? 'Processing...' : 'Buy It Now'}
                              </button>
                            </div>
                          ) : null}
                        </>
                      )}

                      {!isFreeItem && !isBuyNowOnly && (
                        <BiddingPanel
                          currentPrice={item.currentPrice}
                          startingPrice={item.startingPrice}
                          itemId={id}
                          isAuthenticated={status === 'authenticated'}
                          onBidPlaced={() => mutate()}
                          auctionEnded={auctionEnded}
                        />
                      )}
                    </>
                  )}
                </>
              )}

              {/* Share Button */}
              <button
                type="button"
                onClick={handleShare}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    Share Listing
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Accessible Modals */}
      <ConfirmDialog
        open={showCancelDialog}
        title="Cancel this listing?"
        description="Bidders will no longer be able to bid on or claim this item. You can still view cancelled items in your listing history."
        confirmLabel="Cancel Listing"
        variant="danger"
        isLoading={isMutating}
        onConfirm={handleCancelConfirm}
        onCancel={() => setShowCancelDialog(false)}
      />

      <ConfirmDialog
        open={showDeleteDialog}
        title="Delete listing permanently?"
        description="This action cannot be undone and will permanently remove this item and its uploaded images."
        confirmLabel="Delete Listing"
        variant="danger"
        isLoading={isMutating}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setShowDeleteDialog(false)}
      />

      <ExtendAuctionModal
        open={showExtendModal}
        currentEndTime={item.endTime}
        isSubmitting={isMutating}
        onConfirm={handleExtendConfirm}
        onCancel={() => setShowExtendModal(false)}
      />
    </main>
  );
}
