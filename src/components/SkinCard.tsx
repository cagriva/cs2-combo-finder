'use client';

import { useState } from 'react';
import type {
  AlternativeSlotSkin,
  RecommendedSlotItem,
  WearOption,
} from '@/lib/comboEngine';
import type { SlotType } from '@/lib/db';
import {
  CloseIcon,
  ExternalLinkIcon,
  LockIcon,
  SwapIcon,
  UnlockIcon,
} from './Icons';

interface SkinCardProps {
  slot: SlotType;
  item: RecommendedSlotItem | null;
  variant?: 'featured' | 'standard';
  busy?: boolean;
  onToggleLock: (slot: SlotType, item: RecommendedSlotItem) => void;
  onSwapAlternative: (slot: SlotType, alt: AlternativeSlotSkin) => void;
  onSelectWear: (slot: SlotType, option: WearOption) => void;
}

const SLOT_TITLES: Record<SlotType, string> = {
  knife: 'Bıçak',
  gloves: 'Eldiven',
  ak47: 'AK-47',
  m4a4: 'M4A4',
  m4a1s: 'M4A1-S',
  awp: 'AWP',
  deagle: 'Desert Eagle',
  usps: 'USP-S',
  glock: 'Glock-18',
};

const WEAR_BADGE_MAP: Record<
  string,
  { short: string; label: string; className: string }
> = {
  'Factory New': {
    short: 'FN',
    label: 'Factory New',
    className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  'Minimal Wear': {
    short: 'MW',
    label: 'Minimal Wear',
    className: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  'Field-Tested': {
    short: 'FT',
    label: 'Field-Tested',
    className: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  'Well-Worn': {
    short: 'WW',
    label: 'Well-Worn',
    className: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  },
  'Battle-Scarred': {
    short: 'BS',
    label: 'Battle-Scarred',
    className: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  Vanilla: {
    short: 'Vanilla',
    label: 'Standart (Vanilla)',
    className: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  },
};

function formatTry(val: number): string {
  return `${val.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ₺`;
}

function formatUsd(val: number): string {
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SkinCard({
  slot,
  item,
  variant = 'standard',
  busy = false,
  onToggleLock,
  onSwapAlternative,
  onSelectWear,
}: SkinCardProps) {
  const [swapOpen, setSwapOpen] = useState(false);

  if (!item) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-6 text-center">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {SLOT_TITLES[slot]}
        </span>
        <p className="mt-2 text-sm text-slate-400">
          Mevcut bütçe sınırında bu slot için eşleşme dışı bırakıldı.
        </p>
      </div>
    );
  }

  const wearBadge = WEAR_BADGE_MAP[item.wear] ?? {
    short: item.wear,
    label: item.wear,
    className: 'border-slate-600 bg-slate-800 text-slate-300',
  };

  const isFeatured = variant === 'featured';

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-2xl border transition duration-200 ${
        item.isLocked
          ? 'border-amber-500/60 bg-[#0F1420] shadow-[0_0_25px_rgba(245,158,11,0.12)]'
          : 'border-slate-800/90 bg-[#0D111A]/90 hover:border-slate-700'
      }`}
    >
      {/* Rarity accent top hairline */}
      <div
        className="h-0.5 w-full"
        style={{ backgroundColor: item.rarityColor || '#64748b' }}
      />

      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-800/90 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            {SLOT_TITLES[slot]}
          </span>
          {item.phase && (
            <span className="rounded border border-fuchsia-500/35 bg-fuchsia-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300">
              {item.phase}
            </span>
          )}
          {item.isLocked && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
              <LockIcon className="h-2.5 w-2.5" />
              Kilitli
            </span>
          )}
        </div>

        <div
          className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"
          title="Hedef spektrum ve eldiven uyumu"
        >
          <span>%{Math.round(item.matchScore)}</span>
          <span className="hidden text-[10px] font-normal text-emerald-400/80 sm:inline">
            Uyum
          </span>
        </div>
      </div>

      {/* Image Showcase with Radial Dominant Color Glow */}
      <div
        className={`relative flex items-center justify-center px-4 ${
          isFeatured ? 'h-44 py-3' : 'h-32 py-2'
        }`}
        style={{
          background: `radial-gradient(circle at 50% 52%, ${item.primaryHex}33 0%, ${item.primaryHex}0D 42%, transparent 72%)`,
        }}
      >
        <img
          src={item.imageUrl}
          alt={item.name}
          loading="lazy"
          className={`max-h-full w-auto object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)] transition-transform duration-300 group-hover:scale-105 ${
            isFeatured ? 'max-w-[260px]' : 'max-w-[200px]'
          }`}
        />

        {/* Extracted 3 Dominant Color Dots */}
        <div
          className="absolute bottom-2 left-4 flex items-center gap-1.5 rounded-full border border-slate-800/80 bg-slate-950/80 px-2 py-1 backdrop-blur"
          title="Skin görselinden çıkarılan baskın renkler"
        >
          {item.dominantHexes.slice(0, 3).map((hex, i) => (
            <span
              key={`${item.skinId}-hex-${i}`}
              className="h-2.5 w-2.5 rounded-full border border-white/30"
              style={{ backgroundColor: hex }}
              title={hex}
            />
          ))}
        </div>

        {/* Wear Badge */}
        <span
          className={`absolute right-4 bottom-2 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${wearBadge.className}`}
          title={wearBadge.label}
        >
          {wearBadge.short}
        </span>
      </div>

      {/* Skin Info & Prices */}
      <div className="flex flex-1 flex-col justify-between px-4 pb-4">
        <div>
          <h3
            className={`font-display font-semibold leading-snug text-slate-100 ${
              isFeatured ? 'text-base' : 'text-sm'
            }`}
            title={item.marketHashName}
          >
            {item.name}
          </h3>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
            {item.reason}
          </p>
        </div>

        <div className="mt-3 flex items-end justify-between border-t border-slate-800/80 pt-3">
          <div>
            <div
              className={`font-mono font-bold text-amber-400 ${
                isFeatured ? 'text-lg' : 'text-base'
              }`}
            >
              {formatTry(item.priceTRY)}
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              {formatUsd(item.priceUSD)} · Stok: {item.qty}
            </div>
          </div>

          <div className="text-right text-[11px] text-slate-400">
            <div>Palet: %{Math.round(item.paletteScore)}</div>
            {slot !== 'gloves' && (
              <div>Eldiven: %{Math.round(item.gloveSynergyScore)}</div>
            )}
          </div>
        </div>

        {/* Wear Selector Shortcut */}
        {item.wearOptions && item.wearOptions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Aşınma:
            </span>
            {item.wearOptions.map((opt) => {
              const badge = WEAR_BADGE_MAP[opt.wear] ?? {
                short: opt.wear,
                label: opt.wear,
                className: 'border-slate-600 bg-slate-800 text-slate-200',
              };
              const isSelected = opt.wear === item.wear;
              return (
                <button
                  key={`${item.skinId}-wear-${opt.wear}`}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!isSelected) {
                      onSelectWear(slot, opt);
                    }
                  }}
                  title={`${badge.label} · ${formatTry(opt.priceTRY)} (Stok: ${opt.qty})`}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition disabled:opacity-50 ${
                    isSelected
                      ? badge.className
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  {badge.short}
                </button>
              );
            })}
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleLock(slot, item)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
              item.isLocked
                ? 'border-amber-500/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                : 'border-slate-700/90 bg-slate-900 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
            }`}
          >
            {item.isLocked ? (
              <>
                <UnlockIcon className="h-3.5 w-3.5" />
                <span>Kilidi Aç</span>
              </>
            ) : (
              <>
                <LockIcon className="h-3.5 w-3.5" />
                <span>Kilitle</span>
              </>
            )}
          </button>

          {item.alternatives && item.alternatives.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setSwapOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                swapOpen
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                  : 'border-slate-700/90 bg-slate-900 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
              }`}
            >
              <SwapIcon className="h-3.5 w-3.5" />
              <span>Alternatif Değiştir</span>
            </button>
          )}

          <a
            href={item.csfloatSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-500/40 hover:text-amber-300"
          >
            <span>CSFloat&apos;ta Gör</span>
            <ExternalLinkIcon className="h-3 w-3" />
          </a>
        </div>

        {/* Inline Top-5 Alternatives Swap Drawer */}
        {swapOpen && item.alternatives.length > 0 && (
          <div className="mt-3 rounded-xl border border-slate-700/80 bg-[#090D14] p-2.5 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                En İyi 5 Alternatif ({SLOT_TITLES[slot]})
              </span>
              <button
                type="button"
                onClick={() => setSwapOpen(false)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                aria-label="Alternatif listesini kapat"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {item.alternatives.map((alt) => {
                const altWear = WEAR_BADGE_MAP[alt.wear]?.short ?? alt.wear;
                const deltaSign = alt.priceDeltaTRY >= 0 ? '+' : '';
                return (
                  <button
                    key={`${alt.skinId}-${alt.wear}`}
                    type="button"
                    onClick={() => {
                      onSwapAlternative(slot, alt);
                      setSwapOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-slate-800/90 bg-slate-900/70 p-1.5 text-left transition hover:border-sky-500/50 hover:bg-slate-800/80"
                  >
                    <img
                      src={alt.imageUrl}
                      alt={alt.name}
                      className="h-9 w-12 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-100">
                        {alt.name}
                        {alt.phase ? ` (${alt.phase})` : ''}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                        <span className="font-mono text-slate-300">
                          {altWear}
                        </span>
                        <span className="text-emerald-300">
                          %{Math.round(alt.matchScore)} uyum
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <div className="text-xs font-semibold text-amber-300">
                        {formatTry(alt.priceTRY)}
                      </div>
                      <div
                        className={`text-[10px] ${
                          alt.priceDeltaTRY <= 0
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {deltaSign}
                        {alt.priceDeltaTRY.toLocaleString('tr-TR', {
                          maximumFractionDigits: 0,
                        })}{' '}
                        ₺
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
