'use client';

import { useSyncExternalStore } from 'react';

let currentNow = Date.now();
const listeners = new Set<() => void>();
let intervalId: number | null = null;

function startTicker() {
  if (intervalId !== null || typeof window === 'undefined') return;
  currentNow = Date.now();
  intervalId = window.setInterval(() => {
    currentNow = Date.now();
    listeners.forEach((listener) => listener());
  }, 30_000);
}

function stopTickerIfIdle() {
  if (listeners.size === 0 && intervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startTicker();
  return () => {
    listeners.delete(listener);
    stopTickerIfIdle();
  };
}

function getSnapshot(): number {
  return currentNow;
}

function getServerSnapshot(): number | null {
  return null;
}

/**
 * Hydration-safe, React-Compiler-pure current timestamp hook.
 * Returns null during SSR and a live timestamp on the client (refreshed every 30s).
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
