'use client';

import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { AlertCircle, Gift, Lock, Plus } from 'lucide-react';
import { ImageUploader, type UploadedImage } from '@/components/ImageUploader';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { getEndTimeForPreset } from '@/lib/date-utils';

const emptySubscribe = () => () => {};

export default function NewItemPage() {
  const { status } = useSession();
  const { hasPermission } = usePermissions();
  const canCreateListing = hasPermission('CREATE_LISTING');
  const router = useRouter();
  const toast = useToast();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [formError, setFormError] = useState('');
  const [startingPrice, setStartingPrice] = useState('');
  const [buyItNowPrice, setBuyItNowPrice] = useState('');
  const [listingType, setListingType] = useState<'AUCTION' | 'BUY_IT_NOW' | 'BOTH'>('AUCTION');
  const [endTime, setEndTime] = useState(() => getEndTimeForPreset('1week'));
  const [durationPreset, setDurationPreset] = useState('1week');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  const showError = (message: string) => {
    setFormError(message);
    window.setTimeout(() => errorBannerRef.current?.focus(), 0);
  };

  const handleStartingPriceChange = (value: string) => {
    setStartingPrice(value);
    const price = parseFloat(value);
    if (value === '0' || price === 0) {
      setListingType('BUY_IT_NOW');
      setBuyItNowPrice('0');
    }
  };

  const handleDurationPresetChange = (preset: string) => {
    setDurationPreset(preset);
    if (preset !== 'custom') {
      setEndTime(getEndTimeForPreset(preset));
    }
  };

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

  if (!canCreateListing) {
    return (
      <main
        role="main"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4"
      >
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-8 max-w-md w-full text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Seller Access Required
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
            Your account does not currently have permission to create listings. Contact an administrator to request SELLER access.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setUploadError('');
    setFormError('');

    if (uploadedImages.length === 0 && !imageUrl.trim()) {
      setUploadError('Please upload at least one image or provide an image URL.');
      showError('Please upload at least one image or provide an image URL.');
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          description,
          imageUrl: imageUrl.trim() || undefined,
          startingPrice: parseFloat(startingPrice),
          buyItNowPrice: buyItNowPrice ? parseFloat(buyItNowPrice) : undefined,
          listingType,
          endTime: new Date(endTime).toISOString(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        const message =
          errorData.details?.[0]?.message || errorData.error || 'Failed to create item.';
        showError(message);
        setIsSubmitting(false);
        return;
      }

      const { item } = await res.json();

      if (uploadedImages.length > 0 && uploadedImages.some((img) => img.file)) {
        const formData = new FormData();
        uploadedImages.forEach((img) => {
          if (img.file) {
            formData.append('images', img.file);
          }
        });

        const uploadRes = await fetch(`/api/items/${item.id}/images`, {
          method: 'POST',
          body: formData,
        });

        if (!uploadRes.ok) {
          const errorData = await uploadRes.json();
          const msg = `Image upload failed: ${errorData.error || 'Unknown error'}`;
          setUploadError(msg);
          showError(msg);
          setIsSubmitting(false);
          return;
        }
      }

      toast.success('Listing published!');
      router.push(`/item/${item.id}`);
    } catch (error) {
      console.error('Submit error:', error);
      showError('Failed to create listing. Please try again.');
      setIsSubmitting(false);
    }
  };

  const isFreeItem = parseFloat(startingPrice) === 0 || startingPrice === '0';
  const inputClass =
    'w-full px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors';

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="List a New Item"
        subtitle="Create an auction, Buy-It-Now listing, or free giveaway"
        backHref="/dashboard/listings"
        backLabel="Back to My Listings"
        maxWidth="4xl"
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {formError && (
          <div
            ref={errorBannerRef}
            tabIndex={-1}
            role="alert"
            className="mb-6 flex items-start gap-3 p-4 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-xl text-sm text-red-800 dark:text-red-300 outline-none"
          >
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">There was a problem creating your listing</p>
              <p className="mt-0.5">{formError}</p>
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="item-name"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Item Name <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="item-name"
                name="name"
                type="text"
                placeholder="Item Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label
                htmlFor="item-description"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Description <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <textarea
                id="item-description"
                name="description"
                placeholder="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                maxLength={1000}
                className={inputClass}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="starting-price"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Starting Price <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 font-semibold"
                  >
                    $
                  </span>
                  <input
                    id="starting-price"
                    name="startingPrice"
                    type="number"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={startingPrice}
                    onChange={(e) => handleStartingPriceChange(e.target.value)}
                    className={`${inputClass} pl-8 tabular-nums`}
                    min="0"
                    step="0.01"
                    required
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enter 0 to list as a free instant-claim item.
                </p>
              </div>

              {isFreeItem && startingPrice !== '' ? (
                <div>
                  <span className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Listing Type
                  </span>
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg flex items-start gap-2.5">
                    <Gift
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                        FREE ITEM — Buy It Now
                      </p>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                        Free items are automatically claimable by the first person who requests them.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="listing-type"
                    className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Listing Type
                  </label>
                  <select
                    id="listing-type"
                    name="listingType"
                    value={listingType}
                    onChange={(e) =>
                      setListingType(e.target.value as 'AUCTION' | 'BUY_IT_NOW' | 'BOTH')
                    }
                    className={inputClass}
                  >
                    <option value="AUCTION">Auction Only</option>
                    <option value="BUY_IT_NOW">Buy It Now Only</option>
                    <option value="BOTH">Auction + Buy It Now</option>
                  </select>
                </div>
              )}
            </div>

            {!isFreeItem && (listingType === 'BUY_IT_NOW' || listingType === 'BOTH') && (
              <div className="max-w-md">
                <label
                  htmlFor="buy-it-now-price"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Buy It Now Price <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 font-semibold"
                  >
                    $
                  </span>
                  <input
                    id="buy-it-now-price"
                    name="buyItNowPrice"
                    type="number"
                    inputMode="decimal"
                    placeholder="99.99"
                    value={buyItNowPrice}
                    onChange={(e) => setBuyItNowPrice(e.target.value)}
                    className={`${inputClass} pl-8 tabular-nums`}
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Buyers can purchase immediately at this fixed price.
                </p>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="block text-sm font-semibold text-slate-700 dark:text-slate-300">
                Item Images
              </span>
              <ImageUploader
                currentImages={uploadedImages}
                onUploadSuccess={(imgs) => {
                  setUploadedImages(imgs);
                  setUploadError('');
                }}
                onError={(err) => setUploadError(err)}
                maxImages={10}
              />
              {uploadError && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                  {uploadError}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload up to 10 images. The first image will be displayed as the cover photo.
              </p>
            </div>

            <div>
              <label
                htmlFor="image-url"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Or use Image URL
              </label>
              <input
                id="image-url"
                name="imageUrl"
                type="url"
                placeholder="https://example.com/image.jpg"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className={inputClass}
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Optional: provide an external HTTPS image URL instead of uploading files.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label
                  htmlFor="duration-preset"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isFreeItem ? 'Item Duration' : 'Auction Duration'}
                </label>
                <select
                  id="duration-preset"
                  value={durationPreset}
                  onChange={(e) => handleDurationPresetChange(e.target.value)}
                  className={inputClass}
                >
                  <option value="1day">1 Day</option>
                  <option value="3days">3 Days</option>
                  <option value="1week">1 Week (Default)</option>
                  <option value="2weeks">2 Weeks</option>
                  <option value="30days">30 Days</option>
                  <option value="custom">Custom Date &amp; Time</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="end-time"
                  className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {durationPreset === 'custom' ? 'Custom End Date & Time' : 'End Date & Time'}
                </label>
                <input
                  id="end-time"
                  name="endTime"
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    if (durationPreset !== 'custom') {
                      setDurationPreset('custom');
                    }
                  }}
                  className={`${inputClass} disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-600 dark:disabled:text-slate-400`}
                  required
                  disabled={durationPreset !== 'custom'}
                />
                {isFreeItem && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    When this free item will expire if unclaimed.
                  </p>
                )}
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
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer disabled:bg-slate-400 dark:disabled:bg-slate-700 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                {isSubmitting
                  ? 'Creating...'
                  : listingType === 'BUY_IT_NOW' && !isFreeItem
                  ? 'List Buy It Now Item'
                  : 'List Item'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
