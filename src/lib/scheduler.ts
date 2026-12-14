import { getStatusStats, type SystemStatusStats } from './db';

export interface NextSyncInfo {
  nextScheduledSyncAt: string;
  secondsUntilNextSync: number;
  nextSyncInFormatted: string;
}

export interface StatusPayload extends SystemStatusStats, NextSyncInfo {
  schedulerActive: boolean;
  syncInProgress: boolean;
}

/** Formats remaining seconds into a concise Turkish duration string. */
export function formatRemainingDurationTr(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remSeconds = safeSeconds % 60;
  if (minutes <= 0) {
    return `${remSeconds} sn`;
  }
  return `${minutes} dk ${remSeconds} sn`;
}

/** Computes the exact next top-of-hour external cron timestamp and countdown. */
export function getNextHourlySyncInfo(now: Date = new Date()): NextSyncInfo {
  const next = new Date(now.getTime());
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);

  const secondsUntilNextSync = Math.max(
    0,
    Math.ceil((next.getTime() - now.getTime()) / 1000)
  );

  return {
    nextScheduledSyncAt: next.toISOString(),
    secondsUntilNextSync,
    nextSyncInFormatted: formatRemainingDurationTr(secondsUntilNextSync),
  };
}

/** Builds the complete live status payload used by /api/status and server pages. */
export async function getStatusSnapshot(): Promise<StatusPayload> {
  const stats = await getStatusStats();
  return {
    ...stats,
    ...getNextHourlySyncInfo(),
    schedulerActive: true,
    syncInProgress: false,
  };
}
