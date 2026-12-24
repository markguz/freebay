'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, Clock, X } from 'lucide-react';
import { formatAuctionDateTime } from '@/lib/date-utils';
import { useNow } from '@/hooks/useNow';

interface ExtendAuctionModalProps {
  open: boolean;
  currentEndTime: string;
  isSubmitting?: boolean;
  onConfirm: (newEndTimeIso: string) => void | Promise<void>;
  onCancel: () => void;
}

const PRESET_HOURS = [
  { label: '+6 hours', hours: 6 },
  { label: '+1 day', hours: 24 },
  { label: '+3 days', hours: 72 },
  { label: '+7 days', hours: 168 },
];

export function ExtendAuctionModal(props: ExtendAuctionModalProps) {
  if (!props.open) return null;
  return <ExtendAuctionModalDialog {...props} />;
}

function ExtendAuctionModalDialog({
  currentEndTime,
  isSubmitting = false,
  onConfirm,
  onCancel,
}: ExtendAuctionModalProps) {
  const titleId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const nowMs = useNow();
  const [hoursInput, setHoursInput] = useState('24');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    const previousFocused = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previousFocused?.focus();
    };
  }, [isSubmitting, onCancel]);

  const parsedHours = Number(hoursInput);
  const isValidHours =
    Number.isFinite(parsedHours) && parsedHours >= 1 && parsedHours <= 720;

  const projectedEndDate = useMemo(() => {
    if (!isValidHours) return null;
    const base = new Date(currentEndTime);
    if (Number.isNaN(base.getTime())) return null;
    const referenceMs = nowMs !== null ? Math.max(base.getTime(), nowMs) : base.getTime();
    return new Date(referenceMs + parsedHours * 60 * 60 * 1000);
  }, [currentEndTime, isValidHours, parsedHours, nowMs]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidHours || !projectedEndDate) {
      setValidationError('Enter a duration between 1 and 720 hours (up to 30 days).');
      return;
    }
    setValidationError('');
    await onConfirm(projectedEndDate.toISOString());
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id={titleId} className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Extend Auction
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Currently ends {formatAuctionDateTime(currentEndTime)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="p-1.5 -m-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
              Quick Presets
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESET_HOURS.map((preset) => {
                const isSelected = Number(hoursInput) === preset.hours;
                return (
                  <button
                    key={preset.hours}
                    type="button"
                    onClick={() => {
                      setHoursInput(String(preset.hours));
                      setValidationError('');
                    }}
                    aria-pressed={isSelected}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/15'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor={inputId}
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Hours to add
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="number"
              min={1}
              max={720}
              step={1}
              value={hoursInput}
              onChange={(e) => {
                setHoursInput(e.target.value);
                setValidationError('');
              }}
              aria-invalid={Boolean(validationError)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-medium focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none"
              required
            />
            {validationError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                {validationError}
              </p>
            )}
          </div>

          {projectedEndDate && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span>
                New end time:{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatAuctionDateTime(projectedEndDate)}
                </strong>
              </span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isValidHours}
              className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Extending...' : 'Extend Auction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
