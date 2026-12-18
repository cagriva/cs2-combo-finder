'use client';

import { useState } from 'react';
import type {
  AlternativeSlotSkin,
  BudgetStrategy,
  ComboPackage,
  HarmonyMode,
  MinWearPreference,
  RecommendResponse,
  RecommendedSlotItem,
  WearOption,
} from '@/lib/comboEngine';
import type { SlotType } from '@/lib/db';
import { OTHER_KNIFE_TYPES, POPULAR_KNIFE_TYPES } from '@/lib/knifeTypes';
import type { StatusPayload } from '@/lib/scheduler';
import { ColorWheelPicker } from './ColorWheelPicker';
import {
  CheckIcon,
  CloseIcon,
  LockIcon,
  PaletteIcon,
  ShieldAlertIcon,
  SparklesIcon,
} from './Icons';
import { InGamePreviewStudio } from './InGamePreviewStudio';
import { SkinCard } from './SkinCard';
import { TopStatusBar } from './TopStatusBar';

interface ComboWorkbenchProps {
  initialStatus: StatusPayload;
  initialRecommendation: RecommendResponse | null;
}

const HARMONY_OPTIONS: ReadonlyArray<{
  value: HarmonyMode;
  label: string;
  desc: string;
}> = [
  {
    value: 'complementary',
    label: 'Tamamlayıcı',
    desc: '180° karşıt yüksek kontrast',
  },
  {
    value: 'analogous',
    label: 'Analog',
    desc: '±22.5° yumuşak geçiş',
  },
  {
    value: 'monochromatic',
    label: 'Monokromatik',
    desc: 'Aynı renk ailesinin tonları',
  },
  {
    value: 'split_complementary',
    label: 'Bölünmüş Tamamlayıcı',
    desc: 'Karşıtın iki komşusu (±157.5°)',
  },
  {
    value: 'triadic',
    label: 'Triadik',
    desc: '120° aralıklı 3 dengeli ton',
  },
  {
    value: 'custom',
    label: 'Özel',
    desc: 'Yalnızca seçili renkler',
  },
];

const BUDGET_PRESETS = [15_000, 30_000, 60_000, 120_000, 250_000] as const;

const STRATEGY_OPTIONS: ReadonlyArray<{
  value: BudgetStrategy;
  label: string;
  hint: string;
}> = [
  {
    value: 'balanced',
    label: 'Dengeli',
    hint: 'Bıçak %32 · Eldiven %24 · Silahlar %44',
  },
  {
    value: 'knife_glove_heavy',
    label: 'Bıçak + Eldiven Odaklı',
    hint: 'Bıçak ≥%50 · Eldiven ≤%30 · Kalan Silahlar',
  },
  {
    value: 'weapons_heavy',
    label: 'Silah Odaklı',
    hint: 'Bıçak %22 · Eldiven %18 · Silahlar %60',
  },
];

const WEAR_OPTIONS: ReadonlyArray<{ value: MinWearPreference; label: string }> = [
  { value: 'any', label: 'Fark Etmez' },
  { value: 'ft_or_better', label: 'FT ve Üzeri' },
  { value: 'mw_or_better', label: 'MW ve Üzeri' },
];

const PACKAGE_TAB_LABELS: Record<
  ComboPackage['id'],
  { title: string; badge: string }
> = {
  max_color_harmony: { title: 'En Yüksek Uyum', badge: 'Spektrum Odaklı' },
  balanced_clean: { title: 'Dengeli Float', badge: 'Temiz Aşınma' },
  alternative_character: { title: 'Alternatif Kombo', badge: 'Özgün İkili' },
};

const ALL_SLOTS: readonly SlotType[] = [
  'knife',
  'gloves',
  'ak47',
  'm4a4',
  'm4a1s',
  'usps',
  'glock',
  'deagle',
  'awp',
];

const WEAPON_GRID_SLOTS: readonly SlotType[] = [
  'ak47',
  'm4a4',
  'm4a1s',
  'awp',
  'deagle',
  'usps',
  'glock',
];

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function recalculatePackageMetrics(
  pkg: ComboPackage,
  effectiveBudgetTRY: number
): ComboPackage {
  let totalUSD = 0;
  let totalTRY = 0;
  let paletteSum = 0;
  let synergySum = 0;
  let synergyCount = 0;
  let wearSum = 0;
  let count = 0;
  const freq = new Map<string, number>();

  const hasGlove = pkg.slots.gloves !== null;

  for (const slot of ALL_SLOTS) {
    const item = pkg.slots[slot];
    if (!item) continue;
    totalUSD += item.priceUSD;
    totalTRY += item.priceTRY;
    paletteSum += item.paletteScore;
    wearSum += item.wearCleanliness;
    count++;

    if (hasGlove && slot !== 'gloves') {
      synergySum += item.gloveSynergyScore;
      synergyCount++;
    }

    for (let i = 0; i < Math.min(2, item.dominantHexes.length); i++) {
      const hex = item.dominantHexes[i];
      freq.set(hex, (freq.get(hex) ?? 0) + (i === 0 ? 2 : 1));
    }
  }

  const avgPalette = count > 0 ? paletteSum / count : 0;
  const avgSynergy = synergyCount > 0 ? synergySum / synergyCount : avgPalette;

  return {
    ...pkg,
    totalPriceUSD: roundTo(totalUSD, 2),
    totalPriceTRY: roundTo(totalTRY, 2),
    budgetUtilizationPct:
      effectiveBudgetTRY > 0
        ? roundTo((totalTRY / effectiveBudgetTRY) * 100, 1)
        : 0,
    overallHarmonyScore: roundTo(0.52 * avgPalette + 0.48 * avgSynergy, 1),
    gloveWeaponSynergyScore: roundTo(avgSynergy, 1),
    averageWearCleanliness: count > 0 ? roundTo(wearSum / count, 1) : 0,
    extractedPaletteHex: Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([hex]) => hex),
  };
}

export function ComboWorkbench({
  initialStatus,
  initialRecommendation,
}: ComboWorkbenchProps) {
  const [status, setStatus] = useState<StatusPayload>(initialStatus);
  const [selectedColorIds, setSelectedColorIds] = useState<string[]>(['sector-11-ring-5']);
  const [harmonyMode, setHarmonyMode] = useState<HarmonyMode>('complementary');
  const [budgetInput, setBudgetInput] = useState<string>('30000');
  const [allowBudgetFlexibility, setAllowBudgetFlexibility] = useState(false);
  const [budgetStrategy, setBudgetStrategy] = useState<BudgetStrategy>('balanced');
  const [minWearPreference, setMinWearPreference] = useState<MinWearPreference>('any');
  const [allowNeutralAccents, setAllowNeutralAccents] = useState(true);
  const [preferredKnifeType, setPreferredKnifeType] = useState<string>('');
  const [lockedSkins, setLockedSkins] = useState<
    Partial<Record<SlotType, { skinId: string; wear: string; name: string }>>
  >({});

  const [recommendation, setRecommendation] = useState<RecommendResponse | null>(
    initialRecommendation
  );
  const [activePackageId, setActivePackageId] =
    useState<ComboPackage['id']>('max_color_harmony');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const numericBudgetTRY = Math.max(
    1,
    Number.parseFloat(budgetInput.replace(/[^\d.]/g, '')) || 0
  );
  const usdEstimate =
    status.usdTryRate && status.usdTryRate > 0
      ? numericBudgetTRY / status.usdTryRate
      : null;

  async function runRecommend(
    nextLocks = lockedSkins,
    overrideBudgetTRY?: number
  ) {
    const budgetVal = overrideBudgetTRY ?? numericBudgetTRY;
    if (!Number.isFinite(budgetVal) || budgetVal <= 0) {
      setErrorText('Lütfen 0 TL üzerinde geçerli bir bütçe girin.');
      return;
    }

    setLoading(true);
    setErrorText(null);

    const payloadLocks: Record<string, { skinId: string; wear: string }> = {};
    for (const [slot, entry] of Object.entries(nextLocks)) {
      if (entry) {
        payloadLocks[slot] = { skinId: entry.skinId, wear: entry.wear };
      }
    }

    try {
      const res = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedColors: selectedColorIds,
          harmonyMode,
          budgetTRY: budgetVal,
          allowBudgetFlexibility,
          budgetStrategy,
          allowNeutralAccents,
          minWearPreference,
          preferredKnifeType: preferredKnifeType || null,
          lockedSkins: payloadLocks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Öneri oluşturulamadı (HTTP ${res.status})`);
      }
      setRecommendation(data as RecommendResponse);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isNetworkFailure =
        err instanceof TypeError || /failed to fetch/i.test(rawMsg);
      setErrorText(
        isNetworkFailure
          ? 'Sunucuya bağlanılamadı. Yerel Next.js sunucusunun çalıştığından emin olun (npm run start veya npm run dev).'
          : rawMsg || 'Bilinmeyen bir hata oluştu.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleToggleLock(slot: SlotType, item: RecommendedSlotItem) {
    const nextLocks = { ...lockedSkins };
    if (nextLocks[slot]?.skinId === item.skinId) {
      delete nextLocks[slot];
    } else {
      nextLocks[slot] = {
        skinId: item.skinId,
        wear: item.wear,
        name: item.name,
      };
    }
    setLockedSkins(nextLocks);
    void runRecommend(nextLocks);
  }

  function handleClearAllLocks() {
    setLockedSkins({});
    void runRecommend({});
  }

  function handleSwapAlternative(slot: SlotType, alt: AlternativeSlotSkin) {
    if (!recommendation) return;
    const effectiveBudget = recommendation.input.effectiveBudgetTRY;

    const updatedPackages = recommendation.packages.map((pkg) => {
      if (pkg.id !== activePackageId) return pkg;
      const previous = pkg.slots[slot];
      if (!previous) return pkg;

      const prevAsAlt: AlternativeSlotSkin = {
        slot: previous.slot,
        skinId: previous.skinId,
        name: previous.name,
        weaponName: previous.weaponName,
        phase: previous.phase,
        rarityName: previous.rarityName,
        rarityColor: previous.rarityColor,
        imageUrl: previous.imageUrl,
        wear: previous.wear,
        marketHashName: previous.marketHashName,
        priceUSD: previous.priceUSD,
        priceTRY: previous.priceTRY,
        qty: previous.qty,
        csfloatSearchUrl: previous.csfloatSearchUrl,
        primaryHex: previous.primaryHex,
        primaryCellId: previous.primaryCellId,
        dominantHexes: previous.dominantHexes,
        isAchromatic: previous.isAchromatic,
        paletteScore: previous.paletteScore,
        gloveSynergyScore: previous.gloveSynergyScore,
        wearCleanliness: previous.wearCleanliness,
        matchScore: previous.matchScore,
        reason: previous.reason,
        wearOptions: previous.wearOptions,
        priceDeltaTRY: roundTo(previous.priceTRY - alt.priceTRY, 2),
      };

      const remainingAlts = previous.alternatives
        .filter((a) => !(a.skinId === alt.skinId && a.wear === alt.wear))
        .map((a) => ({
          ...a,
          priceDeltaTRY: roundTo(a.priceTRY - alt.priceTRY, 2),
        }));

      const nextAlts = [prevAsAlt, ...remainingAlts].slice(0, 5);

      const newItem: RecommendedSlotItem = {
        slot: alt.slot,
        skinId: alt.skinId,
        name: alt.name,
        weaponName: alt.weaponName,
        phase: alt.phase,
        rarityName: alt.rarityName,
        rarityColor: alt.rarityColor,
        imageUrl: alt.imageUrl,
        wear: alt.wear,
        marketHashName: alt.marketHashName,
        priceUSD: alt.priceUSD,
        priceTRY: alt.priceTRY,
        qty: alt.qty,
        csfloatSearchUrl: alt.csfloatSearchUrl,
        primaryHex: alt.primaryHex,
        primaryCellId: alt.primaryCellId,
        dominantHexes: alt.dominantHexes,
        isAchromatic: alt.isAchromatic,
        isLocked: Boolean(lockedSkins[slot]),
        paletteScore: alt.paletteScore,
        gloveSynergyScore: alt.gloveSynergyScore,
        wearCleanliness: alt.wearCleanliness,
        matchScore: alt.matchScore,
        reason: alt.reason,
        wearOptions: alt.wearOptions,
        alternatives: nextAlts,
      };

      const updatedPkg: ComboPackage = {
        ...pkg,
        slots: {
          ...pkg.slots,
          [slot]: newItem,
        },
      };

      return recalculatePackageMetrics(updatedPkg, effectiveBudget);
    });

    setRecommendation({
      ...recommendation,
      packages: updatedPackages,
    });

    if (lockedSkins[slot]) {
      setLockedSkins((prev) => ({
        ...prev,
        [slot]: { skinId: alt.skinId, wear: alt.wear, name: alt.name },
      }));
    }
  }

  function handleSelectWear(slot: SlotType, option: WearOption) {
    if (!recommendation) return;
    const effectiveBudget = recommendation.input.effectiveBudgetTRY;

    const updatedPackages = recommendation.packages.map((pkg) => {
      if (pkg.id !== activePackageId) return pkg;
      const current = pkg.slots[slot];
      if (!current || current.wear === option.wear) return pkg;

      const updatedReason = current.reason.includes(`(${current.wear})`)
        ? current.reason.replace(`(${current.wear})`, `(${option.wear})`)
        : `${current.reason} (${option.wear})`;

      const updatedAlternatives = current.alternatives.map((alt) => ({
        ...alt,
        priceDeltaTRY: roundTo(alt.priceTRY - option.priceTRY, 2),
      }));

      const updatedItem: RecommendedSlotItem = {
        ...current,
        wear: option.wear,
        marketHashName: option.marketHashName,
        priceUSD: option.priceUSD,
        priceTRY: option.priceTRY,
        qty: option.qty,
        csfloatSearchUrl: option.csfloatSearchUrl,
        wearCleanliness: option.wearCleanliness,
        reason: updatedReason,
        alternatives: updatedAlternatives,
      };

      const updatedPkg: ComboPackage = {
        ...pkg,
        slots: {
          ...pkg.slots,
          [slot]: updatedItem,
        },
      };

      return recalculatePackageMetrics(updatedPkg, effectiveBudget);
    });

    setRecommendation({
      ...recommendation,
      packages: updatedPackages,
    });

    if (lockedSkins[slot]) {
      setLockedSkins((prev) => ({
        ...prev,
        [slot]: prev[slot] ? { ...prev[slot]!, wear: option.wear } : undefined,
      }));
    }
  }

  const activePackage =
    recommendation?.packages.find((p) => p.id === activePackageId) ??
    recommendation?.packages[0] ??
    null;

  const lockedEntries = Object.entries(lockedSkins).filter(
    (entry): entry is [SlotType, { skinId: string; wear: string; name: string }] =>
      Boolean(entry[1])
  );

  return (
    <div className="min-h-screen">
      <TopStatusBar status={status} onStatusUpdated={setStatus} />

      <main className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[370px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]">
          {/* LEFT CONTROL PANEL */}
          <aside className="space-y-5 rounded-2xl border border-slate-800/90 bg-[#0D111A]/90 p-5 shadow-2xl lg:sticky lg:top-[76px] lg:self-start">
            <ColorWheelPicker
              selectedColorIds={selectedColorIds}
              harmonyMode={harmonyMode}
              onChangeColors={setSelectedColorIds}
            />

            {/* Harmony Mode */}
            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Renk Armonisi Modu
                </label>
                <span className="text-[11px] text-slate-400">
                  {HARMONY_OPTIONS.find((o) => o.value === harmonyMode)?.desc}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {HARMONY_OPTIONS.map((opt) => {
                  const active = harmonyMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setHarmonyMode(opt.value)}
                      className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                        active
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:bg-slate-800/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget (TRY) */}
            <div className="space-y-2.5 border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="budget-try-input"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Toplam Bütçe (TL)
                </label>
                {usdEstimate !== null && (
                  <span className="font-mono text-xs text-amber-300/90">
                    ≈ ${usdEstimate.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  id="budget-try-input"
                  type="number"
                  min={100}
                  step={500}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-10 font-mono text-base font-semibold text-slate-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  placeholder="30000"
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-sm font-bold text-amber-400">
                  ₺
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {BUDGET_PRESETS.map((preset) => {
                  const isCurrent = numericBudgetTRY === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBudgetInput(String(preset))}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                        isCurrent
                          ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {preset.toLocaleString('tr-TR')} ₺
                    </button>
                  );
                })}
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2 text-xs">
                <span className="text-slate-300">+%5 Bütçe Esnekliği</span>
                <input
                  type="checkbox"
                  checked={allowBudgetFlexibility}
                  onChange={(e) => setAllowBudgetFlexibility(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </div>

            {/* Budget Strategy */}
            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Bütçe Dağılım Stratejisi
              </span>
              <div className="space-y-1.5">
                {STRATEGY_OPTIONS.map((opt) => {
                  const active = budgetStrategy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setBudgetStrategy(opt.value)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-[10px] text-slate-400">
                        {opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Knife Model Filter */}
            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="knife-type-select"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Bıçak Modeli
                </label>
                {preferredKnifeType && (
                  <button
                    type="button"
                    onClick={() => setPreferredKnifeType('')}
                    className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
                  >
                    Tümü
                  </button>
                )}
              </div>
              <select
                id="knife-type-select"
                value={preferredKnifeType}
                onChange={(e) => {
                  const val = e.target.value;
                  setPreferredKnifeType(val);
                  if (val && lockedSkins.knife) {
                    const next = { ...lockedSkins };
                    delete next.knife;
                    setLockedSkins(next);
                  }
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="">Tümü (En Uyumlu Bıçak)</option>
                <optgroup label="Popüler Bıçaklar">
                  {POPULAR_KNIFE_TYPES.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Diğer Bıçak Modelleri">
                  {OTHER_KNIFE_TYPES.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Min Wear & Neutral Accents */}
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Minimum Aşınma Tercihi
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {WEAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMinWearPreference(opt.value)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                        minWearPreference === opt.value
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={allowNeutralAccents}
                onClick={() => setAllowNeutralAccents((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-left transition hover:border-slate-700"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    Nötr Tamamlayıcılara İzin Ver
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Siyah/Beyaz/Gri skinlerle kontrast dengeleme
                  </div>
                </div>
                <span
                  className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
                    allowNeutralAccents ? 'bg-amber-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      allowNeutralAccents ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* Active Locked Skins Bar */}
            {lockedEntries.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                    <LockIcon className="h-3.5 w-3.5" />
                    Kilitli Skinler ({lockedEntries.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleClearAllLocks}
                    className="text-[11px] font-medium text-amber-300 underline hover:text-amber-100"
                  >
                    Tümünü Aç
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lockedEntries.map(([slot, info]) => (
                    <span
                      key={`locked-chip-${slot}`}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-200"
                    >
                      <span className="truncate max-w-[160px]">{info.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...lockedSkins };
                          delete next[slot];
                          setLockedSkins(next);
                          void runRecommend(next);
                        }}
                        className="text-slate-400 hover:text-white"
                        aria-label={`${info.name} kilidini kaldır`}
                      >
                        <CloseIcon className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => void runRecommend()}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 font-display text-sm font-bold tracking-wide text-slate-950 shadow-[0_0_25px_rgba(245,158,11,0.28)] transition hover:from-amber-400 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <SparklesIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>
                {loading ? 'Kombo Optimize Ediliyor...' : 'Uyumlu Kombo Oluştur'}
              </span>
            </button>
          </aside>

          {/* RIGHT MAIN STAGE */}
          <section className="min-w-0 space-y-5">
            {errorText && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
                <ShieldAlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorText}</span>
              </div>
            )}

            {recommendation?.budgetWarning && (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4">
                <div className="flex items-start gap-3">
                  <ShieldAlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div className="space-y-1.5 text-sm">
                    <p className="font-semibold text-amber-200">
                      {recommendation.budgetWarning}
                    </p>
                    {recommendation.minimumFullComboSuggestion && (
                      <p className="text-xs text-amber-100/80">
                        {recommendation.minimumFullComboSuggestion.message} (Önerilen
                        en ucuz çift:{' '}
                        <strong>
                          {recommendation.minimumFullComboSuggestion.knife.name}
                        </strong>{' '}
                        +{' '}
                        <strong>
                          {recommendation.minimumFullComboSuggestion.gloves.name}
                        </strong>
                        )
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {recommendation && activePackage ? (
              <>
                {/* 3 Package Tabs */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {recommendation.packages.map((pkg) => {
                    const meta = PACKAGE_TAB_LABELS[pkg.id];
                    const isActive = pkg.id === activePackage.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setActivePackageId(pkg.id)}
                        className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                          isActive
                            ? 'border-amber-500/70 bg-gradient-to-br from-amber-500/15 via-[#101624] to-[#0D111A] shadow-[0_0_24px_rgba(245,158,11,0.14)]'
                            : 'border-slate-800/90 bg-[#0D111A]/75 hover:border-slate-700 hover:bg-slate-900/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-display text-sm font-bold ${
                              isActive ? 'text-amber-300' : 'text-slate-200'
                            }`}
                          >
                            {meta.title}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                            {isActive && <CheckIcon className="h-3 w-3" />}
                            {Math.round(pkg.overallHarmonyScore)}/100
                          </span>
                        </div>

                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-[11px] text-slate-400">
                            {meta.badge}
                          </span>
                          <span className="font-mono text-sm font-bold text-slate-100">
                            {pkg.totalPriceTRY.toLocaleString('tr-TR', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            ₺
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Package Summary Card */}
                <div className="rounded-2xl border border-slate-800/90 bg-[#0D111A]/90 p-5 shadow-xl">
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
                    <div className="space-y-2 md:col-span-5">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span>Toplam Envanter Tutarı</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {recommendation.computedInMs} ms
                        </span>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="font-mono text-2xl font-bold text-amber-400 sm:text-3xl">
                          {activePackage.totalPriceTRY.toLocaleString('tr-TR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          ₺
                        </span>
                        <span className="font-mono text-sm text-slate-400">
                          ($
                          {activePackage.totalPriceUSD.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                          )
                        </span>
                      </div>

                      {/* Budget Utilization Bar */}
                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>
                            Bütçe Kullanımı (%
                            {activePackage.budgetUtilizationPct})
                          </span>
                          <span className="font-mono">
                            Limit:{' '}
                            {recommendation.input.effectiveBudgetTRY.toLocaleString(
                              'tr-TR'
                            )}{' '}
                            ₺
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              activePackage.budgetUtilizationPct > 100
                                ? 'bg-rose-500'
                                : 'bg-gradient-to-r from-amber-500 to-emerald-400'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(4, activePackage.budgetUtilizationPct)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Harmony Metrics */}
                    <div className="grid grid-cols-3 gap-2.5 md:col-span-4">
                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-center">
                        <div className="text-[11px] text-slate-400">
                          Renk Uyumu
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
                          {Math.round(activePackage.overallHarmonyScore)}
                          <span className="text-xs font-normal text-slate-500">
                            /100
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-center">
                        <div className="text-[11px] text-slate-400">
                          Eldiven Sinerjisi
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold text-sky-400">
                          {Math.round(activePackage.gloveWeaponSynergyScore)}
                          <span className="text-xs font-normal text-slate-500">
                            /100
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-center">
                        <div className="text-[11px] text-slate-400">
                          Float Temizliği
                        </div>
                        <div className="mt-1 font-mono text-xl font-bold text-amber-300">
                          {Math.round(activePackage.averageWearCleanliness)}
                          <span className="text-xs font-normal text-slate-500">
                            /100
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Extracted Common Combo Palette Strip */}
                    <div className="space-y-2 md:col-span-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                        <PaletteIcon className="h-3.5 w-3.5 text-amber-400" />
                        <span>Kombo Renk Paleti</span>
                      </div>
                      <div className="flex h-8 overflow-hidden rounded-xl border border-slate-700/80">
                        {activePackage.extractedPaletteHex.map((hex, i) => (
                          <div
                            key={`${activePackage.id}-pal-${i}`}
                            className="flex-1 transition-all hover:flex-[1.4]"
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1 font-mono text-[10px] text-slate-400">
                        {activePackage.extractedPaletteHex.map((hex, i) => (
                          <span key={`lbl-${i}`}>{hex}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2.5D/3D FPS In-Game Preview Studio */}
                <InGamePreviewStudio activePackage={activePackage} />

                {/* Top Featured Row: Knife + Gloves */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <SkinCard
                    slot="knife"
                    item={activePackage.slots.knife}
                    variant="featured"
                    busy={loading}
                    onToggleLock={handleToggleLock}
                    onSwapAlternative={handleSwapAlternative}
                    onSelectWear={handleSelectWear}
                  />
                  <SkinCard
                    slot="gloves"
                    item={activePackage.slots.gloves}
                    variant="featured"
                    busy={loading}
                    onToggleLock={handleToggleLock}
                    onSwapAlternative={handleSwapAlternative}
                    onSelectWear={handleSelectWear}
                  />
                </div>

                {/* Bottom 7 Weapons Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {WEAPON_GRID_SLOTS.map((slot) => (
                    <SkinCard
                      key={`${activePackage.id}-${slot}`}
                      slot={slot}
                      item={activePackage.slots[slot]}
                      variant="standard"
                      busy={loading}
                      onToggleLock={handleToggleLock}
                      onSwapAlternative={handleSwapAlternative}
                      onSelectWear={handleSelectWear}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center">
                <p className="text-sm text-slate-300">
                  Sol panelden renk ve bütçe seçip{' '}
                  <strong>&ldquo;Uyumlu Kombo Oluştur&rdquo;</strong> butonuna basın.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
