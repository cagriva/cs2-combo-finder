'use client';

import { useEffect, useState } from 'react';
import type { StatusPayload } from '@/lib/scheduler';
import { RefreshIcon } from './Icons';

interface TopStatusBarProps {
  status: StatusPayload;
  onStatusUpdated: (next: StatusPayload) => void;
}

function formatMinutesAgo(iso: string | null, nowMs: number): string {
  if (!iso) return 'henüz güncellenmedi';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'bilinmiyor';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 1) return 'az önce güncellendi';
  if (diffMin < 60) return `${diffMin} dk önce güncellendi`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0
    ? `${hours} sa ${mins} dk önce güncellendi`
    : `${hours} sa önce güncellendi`;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TopStatusBar({ status, onStatusUpdated }: TopStatusBarProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const targetNextMs = Date.parse(status.nextScheduledSyncAt);
  const deterministicServerNowMs = Number.isFinite(targetNextMs)
    ? targetNextMs - status.secondsUntilNextSync * 1000
    : 0;
  const effectiveNowMs = nowMs ?? deterministicServerNowMs;
  const remainingSec =
    nowMs !== null && Number.isFinite(targetNextMs)
      ? Math.max(0, Math.ceil((targetNextMs - nowMs) / 1000))
      : status.secondsUntilNextSync;

  useEffect(() => {
    if (remainingSec === 0) {
      let active = true;
      fetch('/api/status', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.totalSkins !== undefined) {
            onStatusUpdated(data);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [remainingSec, onStatusUpdated]);

  async function handleManualRefresh() {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/sync/prices', { method: 'POST' });
      const data = await res.json();
      if (data.status) {
        onStatusUpdated(data.status);
      }
      if (!res.ok) {
        setNotice({
          type: 'error',
          text: data.error || `Yenileme başarısız (HTTP ${res.status}).`,
        });
        return;
      }
      setNotice({
        type: 'success',
        text: 'CSFloat fiyatları ve USD/TRY kuru güncellendi.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bağlantı hatası oluştu.',
      });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0F17]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-gradient-to-br from-amber-500/20 to-amber-600/5 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
            <span className="font-display text-sm font-bold tracking-wider text-amber-400">
              CS2
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base font-bold tracking-tight text-slate-100 sm:text-lg">
                CS2 Combo Finder
              </h1>
              <span className="hidden rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-block">
                CIELAB + CSFloat
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Bilimsel renk uyumu ve TL bütçe bazlı 9 slot envanter mimarı
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Live CSFloat Sync + Countdown */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            <span className="text-slate-300">
              CSFloat Fiyatları:{' '}
              <strong className="font-medium text-slate-100">
                {formatMinutesAgo(status.pricesLastSyncAt, effectiveNowMs)}
              </strong>
            </span>
            <span className="hidden h-3 w-px bg-slate-700 sm:inline-block" />
            <span
              className="hidden font-mono text-[11px] text-amber-300/90 sm:inline-block"
              title="Sonraki otomatik saatlik senkronizasyon"
            >
              Sonraki: {formatCountdown(remainingSec)}
            </span>
          </div>

          {/* Live USD/TRY Rate */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs">
            <span className="text-slate-400">Kur:</span>
            <span className="font-mono font-semibold text-amber-400">
              {status.usdTryRate !== null
                ? `1 USD = ${status.usdTryRate.toLocaleString('tr-TR', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} ₺`
                : 'Bekleniyor'}
            </span>
          </div>

          {/* Total Scanned Skins */}
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 lg:flex">
            <span className="font-mono font-semibold text-slate-100">
              {status.totalSkins.toLocaleString('tr-TR')}
            </span>
            <span className="text-slate-400">Skin ·</span>
            <span className="font-mono font-semibold text-slate-100">
              {status.pricedVariants.toLocaleString('tr-TR')}
            </span>
            <span className="text-slate-400">Fiyat</span>
          </div>

          {/* Manual Refresh Button */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:border-amber-400/60 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshIcon
              className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
            />
            <span>{syncing ? 'Yenileniyor...' : 'Fiyatları Yenile'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`border-t px-4 py-1.5 text-center text-xs ${
            notice.type === 'error'
              ? 'border-rose-500/30 bg-rose-950/60 text-rose-200'
              : 'border-emerald-500/30 bg-emerald-950/60 text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      )}
    </header>
  );
}
