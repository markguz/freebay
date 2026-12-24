'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Calendar, Info, Save } from 'lucide-react';
import { ImageUploader, type UploadedImage } from '@/components/ImageUploader';
import { PageHeader } from '@/components/ui/PageHeader';
import { ExtendAuctionModal } from '@/components/ui/ExtendAuctionModal';
import { useToast } from '@/components/ui/ToastProvider';
import { formatAuctionDateTime, toLocalDateTimeInputValue } from '@/lib/date-utils';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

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
  status: string;
  listingType: 'AUCTION' | 'BUY_IT_NOW' | 'BOTH';
  ownerId: string;
  bids?: Array<{ id: string }>;
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
};

export default function EditItemPage({ params }: Props) {
  const { id } = use(params);
  const { data: session, status } = useSession();
  const router = useRouter();
  const toast = useToast();

  const { data: item, error, mutate } = useSWR<Item>(`/api/items/${id}`, fetcher);
  const { data: imagesData, mutate: mutateImages } = useSWR<{ images?: UploadedImage[] }>(
    `/api/items/${id}/images`,
    fetcher
  );

  const [formOverrides, setFormOverrides] = useState<{
    name?: string;
    description?: string;
    startingPrice?: number;
    buyItNowPrice?: number;
    listingType?: 'AUCTION' | 'BUY_IT_NOW' | 'BOTH';
    endTime?: string;
  }>({});

  const formData = {
    name: formOverrides.name ?? item?.name ?? '',
    description: formOverrides.description ?? item?.description ?? '',
    startingPrice: formOverrides.startingPrice ?? item?.startingPrice ?? 0,
    buyItNowPrice: formOverrides.buyItNowPrice ?? item?.buyItNowPrice ?? 0,
    listingType:
      formOverrides.listingType ??
      item?.listingType ??
      ('AUCTION' as 'AUCTION' | 'BUY_IT_NOW' | 'BOTH'),
    endTime:
      formOverrides.endTime ??
      (item?.endTime ? toLocalDateTimeInputValue(item.endTime) : ''),
  };
  const setFormData = (next: typeof formData) => setFormOverrides(next);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [showExtendModal, setShowExtendModal] = useState(false);
  const [isExtending, setIsExtending] = useState(false);

  const existingImages = imagesData?.images ?? [];

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (item && session?.user?.id) {
      const isOwner = item.ownerId === session.user.id;
      const isAdmin = session.user.role === 'ADMIN';
      if (!isOwner && !isAdmin) {
        router.push('/dashboard/listings');
      }
    }
  }, [item, session, router]);

  if (error) {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 dark:bg-red-500/15 border border-red-100 dark:border-red-500/30 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Listing Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            This item couldn&apos;t be found or you do not have access to edit it.
          </p>
          <Link
            href="/dashboard/listings"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to Listings
          </Link>
        </div>
      </main>
    );
  }

  if (status === 'loading' || !item) {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
      >
        <div
          role="status"
          aria-label="Loading listing"
          className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"
        />
      </main>
    );
  }

  const isActive = item.status === 'ACTIVE';
  const hasBids = (item.bids?.length ?? 0) > 0;
  const canEditDescription = isActive;
  const canEditName = isActive;
  const canEditPricing = isActive && !hasBids;

  const statusNotice = !isActive
    ? `Cannot edit a ${item.status.toLowerCase()} item. View it in your listings for details.`
    : hasBids
    ? 'Bids have been placed on this listing. You can still edit the name, description, and images, or extend the end time.'
    : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const updateData: Record<string, unknown> = {
        name: formData.name,
        description: formData.description,
      };

      if (canEditPricing) {
        updateData.startingPrice = formData.startingPrice;
        updateData.buyItNowPrice = formData.buyItNowPrice;
        updateData.listingType = formData.listingType;
        updateData.endTime = new Date(formData.endTime).toISOString();
      }

      const res = await fetch(`/api/items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });

      if (!res.ok) {
        const errorData = await res.json();
        setSubmitError(errorData.error || 'Failed to update item');
        setIsSubmitting(false);
        return;
      }

      toast.success('Listing updated successfully.');
      router.push('/dashboard/listings');
    } catch (err) {
      setSubmitError('An error occurred while updating.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExtendConfirm = async (newEndTimeIso: string) => {
    setIsExtending(true);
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
      setIsExtending(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed transition-colors';

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Edit Listing"
        subtitle="Update your auction details and manage photos"
        backHref="/dashboard/listings"
        backLabel="Back to My Listings"
        maxWidth="4xl"
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-800 dark:text-red-300"
          >
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-medium">{submitError}</p>
          </div>
        )}

        {statusNotice && (
          <div
            role={isActive ? 'status' : 'alert'}
            className={`p-4 rounded-xl border ${
              !isActive
                ? 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-300'
                : 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30 text-blue-900 dark:text-blue-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <Info
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  !isActive ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                }`}
                aria-hidden="true"
              />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold">{statusNotice}</p>
                {isActive && hasBids && (
                  <>
                    <ul className="text-xs text-blue-800 dark:text-blue-300 space-y-1 list-disc list-inside">
                      <li>Editable: Item name, description, and images</li>
                      <li>Locked for bid integrity: Pricing, listing type, and direct end time</li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => setShowExtendModal(true)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" aria-hidden="true" />
                      Extend Auction
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Item Name <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                disabled={!canEditName}
                className={inputClass}
                required
                maxLength={100}
              />
            </div>

            <div>
              <label
                htmlFor="description"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Description
              </label>
              <textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                disabled={!canEditDescription}
                rows={4}
                className={inputClass}
                maxLength={1000}
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="block text-sm font-semibold text-slate-700 dark:text-slate-300">
                Item Images
              </span>
              <ImageUploader
                key={existingImages.map((img) => `${img.id}:${img.order}`).join('|')}
                itemId={id}
                currentImages={existingImages}
                onUploadSuccess={() => {
                  setUploadError('');
                  void mutateImages();
                }}
                onError={(err) => setUploadError(err)}
                maxImages={10}
              />
              {uploadError && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400 mt-1">
                  {uploadError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label
                  htmlFor="startingPrice"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Starting Price <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  type="number"
                  id="startingPrice"
                  value={formData.startingPrice}
                  onChange={(e) =>
                    setFormData({ ...formData, startingPrice: Number(e.target.value) })
                  }
                  disabled={!canEditPricing}
                  step="0.01"
                  min="0"
                  className={`${inputClass} tabular-nums`}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="buyItNowPrice"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Buy It Now Price
                </label>
                <input
                  type="number"
                  id="buyItNowPrice"
                  value={formData.buyItNowPrice}
                  onChange={(e) =>
                    setFormData({ ...formData, buyItNowPrice: Number(e.target.value) })
                  }
                  disabled={!canEditPricing}
                  step="0.01"
                  min="0"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="listingType"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Listing Type <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <select
                  id="listingType"
                  value={formData.listingType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      listingType: e.target.value as Item['listingType'],
                    })
                  }
                  disabled={!canEditPricing}
                  className={inputClass}
                  required
                >
                  <option value="AUCTION">Auction Only</option>
                  <option value="BUY_IT_NOW">Buy It Now Only</option>
                  <option value="BOTH">Both (Auction + Buy It Now)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="endTime"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Auction End Time <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  type="datetime-local"
                  id="endTime"
                  value={formData.endTime}
                  onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                  disabled={!canEditPricing}
                  className={inputClass}
                  required
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Current end time: {formatAuctionDateTime(item.endTime)}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-800">
              <Link
                href="/dashboard/listings"
                className="px-5 py-2.5 text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || !isActive}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold shadow-xs disabled:bg-slate-400 dark:disabled:bg-slate-700 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ExtendAuctionModal
        open={showExtendModal}
        currentEndTime={item.endTime}
        isSubmitting={isExtending}
        onConfirm={handleExtendConfirm}
        onCancel={() => setShowExtendModal(false)}
      />
    </main>
  );
}
