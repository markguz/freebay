/**
 * Date and time formatting helpers for auction listings and bidding UI.
 */

export function toLocalDateTimeInputValue(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';

  const pad = (value: number) => String(value).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function getEndTimeForPreset(preset: string): string {
  const target = new Date();
  let daysToAdd = 7;

  switch (preset) {
    case '1day':
      daysToAdd = 1;
      break;
    case '3days':
      daysToAdd = 3;
      break;
    case '1week':
      daysToAdd = 7;
      break;
    case '2weeks':
      daysToAdd = 14;
      break;
    case '30days':
      daysToAdd = 30;
      break;
  }

  target.setDate(target.getDate() + daysToAdd);
  return toLocalDateTimeInputValue(target);
}

export function formatAuctionDateTime(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return 'Invalid date';

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export interface TimeRemainingInfo {
  label: string;
  isEnded: boolean;
  isUrgent: boolean; // < 24 hours
  isCritical: boolean; // < 1 hour
  remainingMs: number;
}

export function getTimeRemainingInfo(
  endTime: Date | string,
  nowMs: number = Date.now()
): TimeRemainingInfo {
  const endMs =
    typeof endTime === 'string' ? new Date(endTime).getTime() : endTime.getTime();
  const remainingMs = endMs - nowMs;

  if (Number.isNaN(endMs) || remainingMs <= 0) {
    return {
      label: 'Ended',
      isEnded: true,
      isUrgent: false,
      isCritical: false,
      remainingMs: 0,
    };
  }

  const totalMinutes = Math.floor(remainingMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  let label: string;
  if (days > 0) {
    label = hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
  } else if (totalHours > 0) {
    label = minutes > 0 ? `${totalHours}h ${minutes}m left` : `${totalHours}h left`;
  } else if (totalMinutes > 0) {
    label = `${totalMinutes}m left`;
  } else {
    label = '< 1m left';
  }

  return {
    label,
    isEnded: false,
    isUrgent: remainingMs < 24 * 60 * 60 * 1000,
    isCritical: remainingMs < 60 * 60 * 1000,
    remainingMs,
  };
}
