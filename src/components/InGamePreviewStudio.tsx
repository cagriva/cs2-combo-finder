'use client';

import { useEffect, useState } from 'react';
import type { ComboPackage, RecommendedSlotItem } from '@/lib/comboEngine';
import type { SlotType } from '@/lib/db';

interface InGamePreviewStudioProps {
  activePackage: ComboPackage;
}

type PreviewViewMode = 'character' | 'showcase' | 'inspect';
type AgentSleeveId = 'ct' | 't' | 'sleeveless';
type HandSide = 'right' | 'left';

type MapPresetId =
  | 'mirage'
  | 'dust2'
  | 'inferno'
  | 'nuke'
  | 'ancient'
  | 'studio';

interface MapPreset {
  id: MapPresetId;
  label: string;
  backgroundImage?: string;
  skyBg: string;
  floorTint: string;
  ambientLight: string;
  horizonGlow: string;
  silhouetteColor: string;
}

interface CharacterRigSpec {
  ammo: string;
  weaponClass: string;
  weaponTransform: string;
  inspectTransform: string;
  leftHandClass: string;
  rightHandClass: string;
}

const MAP_PRESETS: readonly MapPreset[] = [
  {
    id: 'mirage',
    label: 'Mirage',
    backgroundImage: '/maps/mirage.webp',
    skyBg:
      'linear-gradient(180deg, #1b283b 0%, #3a3530 48%, #241d17 75%, #110e0b 100%)',
    floorTint: 'rgba(245, 158, 11, 0.22)',
    ambientLight: 'rgba(251, 191, 36, 0.20)',
    horizonGlow: 'rgba(245, 158, 11, 0.16)',
    silhouetteColor: 'rgba(25, 20, 16, 0.55)',
  },
  {
    id: 'dust2',
    label: 'Dust 2',
    backgroundImage: '/maps/dust2.webp',
    skyBg:
      'linear-gradient(180deg, #273b53 0%, #5c5040 50%, #2d251b 78%, #15120e 100%)',
    floorTint: 'rgba(251, 191, 36, 0.20)',
    ambientLight: 'rgba(253, 224, 71, 0.16)',
    horizonGlow: 'rgba(234, 179, 8, 0.18)',
    silhouetteColor: 'rgba(31, 25, 17, 0.55)',
  },
  {
    id: 'inferno',
    label: 'Inferno',
    backgroundImage: '/maps/inferno.webp',
    skyBg:
      'linear-gradient(180deg, #2b1d28 0%, #4b2b27 50%, #221716 78%, #0f0b0b 100%)',
    floorTint: 'rgba(249, 115, 22, 0.22)',
    ambientLight: 'rgba(251, 146, 60, 0.18)',
    horizonGlow: 'rgba(239, 68, 68, 0.15)',
    silhouetteColor: 'rgba(26, 15, 15, 0.58)',
  },
  {
    id: 'nuke',
    label: 'Nuke',
    backgroundImage: '/maps/nuke.webp',
    skyBg:
      'linear-gradient(180deg, #10253a 0%, #1c3a4f 50%, #111c26 78%, #090e14 100%)',
    floorTint: 'rgba(56, 189, 248, 0.22)',
    ambientLight: 'rgba(56, 189, 248, 0.18)',
    horizonGlow: 'rgba(14, 165, 233, 0.18)',
    silhouetteColor: 'rgba(9, 17, 26, 0.62)',
  },
  {
    id: 'ancient',
    label: 'Ancient',
    backgroundImage: '/maps/ancient.webp',
    skyBg:
      'linear-gradient(180deg, #10261f 0%, #1b362b 50%, #121e19 78%, #090f0c 100%)',
    floorTint: 'rgba(16, 185, 129, 0.22)',
    ambientLight: 'rgba(52, 211, 153, 0.16)',
    horizonGlow: 'rgba(16, 185, 129, 0.18)',
    silhouetteColor: 'rgba(9, 19, 14, 0.60)',
  },
  {
    id: 'studio',
    label: 'Karanlık Stüdyo',
    skyBg:
      'linear-gradient(180deg, #0b0f17 0%, #131926 52%, #0c1018 82%, #07090e 100%)',
    floorTint: 'rgba(148, 163, 184, 0.16)',
    ambientLight: 'rgba(226, 232, 240, 0.12)',
    horizonGlow: 'rgba(148, 163, 184, 0.10)',
    silhouetteColor: 'rgba(8, 11, 17, 0.50)',
  },
];

const AGENT_SLEEVES: Record<
  AgentSleeveId,
  { label: string; bg: string; cuff: string }
> = {
  ct: {
    label: 'CT',
    bg: 'linear-gradient(135deg, #192538 0%, #263954 55%, #111926 100%)',
    cuff: '#0f172a',
  },
  t: {
    label: 'T',
    bg: 'linear-gradient(135deg, #4b4132 0%, #655742 55%, #2f281e 100%)',
    cuff: '#272018',
  },
  sleeveless: {
    label: 'Kolsüz',
    bg: 'linear-gradient(135deg, #8e674f 0%, #ad8064 55%, #6d4d3a 100%)',
    cuff: '#18181b',
  },
};

const EQUIP_SLOTS: ReadonlyArray<{
  slot: SlotType;
  hotkey: string;
  label: string;
}> = [
  { slot: 'knife', hotkey: '3', label: 'Bıçak' },
  { slot: 'ak47', hotkey: '1', label: 'AK-47' },
  { slot: 'm4a4', hotkey: '1', label: 'M4A4' },
  { slot: 'm4a1s', hotkey: '1', label: 'M4A1-S' },
  { slot: 'awp', hotkey: '1', label: 'AWP' },
  { slot: 'deagle', hotkey: '2', label: 'Deagle' },
  { slot: 'usps', hotkey: '2', label: 'USP-S' },
  { slot: 'glock', hotkey: '2', label: 'Glock-18' },
];

const CHARACTER_RIGS: Record<SlotType, CharacterRigSpec> = {
  knife: {
    ammo: '∞',
    weaponClass:
      'right-[14%] bottom-[16%] w-[54%] max-w-[325px] sm:right-[19%] sm:w-[44%]',
    weaponTransform:
      'translateZ(82px) rotateY(-16deg) rotateX(8deg) rotateZ(-6deg)',
    inspectTransform:
      'translateZ(108px) rotateY(22deg) rotateX(-6deg) rotateZ(-16deg) scale(1.08)',
    leftHandClass:
      'left-[4%] bottom-[1%] w-[40%] max-w-[230px] sm:left-[12%] sm:w-[32%]',
    rightHandClass:
      'right-[6%] bottom-[1%] w-[38%] max-w-[220px] sm:right-[11%] sm:w-[30%]',
  },
  gloves: {
    ammo: '∞',
    weaponClass: 'right-[18%] bottom-[20%] w-[48%] max-w-[300px]',
    weaponTransform: 'translateZ(70px)',
    inspectTransform: 'translateZ(95px) scale(1.06)',
    leftHandClass: 'left-[8%] bottom-[6%] w-[36%] max-w-[210px]',
    rightHandClass: 'right-[8%] bottom-[6%] w-[36%] max-w-[210px]',
  },
  ak47: {
    ammo: '30 / 90',
    weaponClass:
      'right-[2%] bottom-[16%] w-[76%] max-w-[450px] sm:right-[6%] sm:w-[64%]',
    weaponTransform:
      'translateZ(84px) rotateY(-20deg) rotateX(7deg) rotateZ(10deg)',
    inspectTransform:
      'translateZ(112px) rotateY(16deg) rotateX(-5deg) rotateZ(-8deg) scale(1.06)',
    leftHandClass:
      'left-[26%] bottom-[14%] w-[36%] max-w-[200px] sm:left-[34%] sm:w-[28%]',
    rightHandClass:
      'right-[4%] bottom-[3%] w-[34%] max-w-[190px] sm:right-[10%] sm:w-[27%]',
  },
  m4a4: {
    ammo: '30 / 90',
    weaponClass:
      'right-[2%] bottom-[16%] w-[76%] max-w-[450px] sm:right-[6%] sm:w-[64%]',
    weaponTransform:
      'translateZ(84px) rotateY(-20deg) rotateX(7deg) rotateZ(10deg)',
    inspectTransform:
      'translateZ(112px) rotateY(16deg) rotateX(-5deg) rotateZ(-8deg) scale(1.06)',
    leftHandClass:
      'left-[26%] bottom-[14%] w-[36%] max-w-[200px] sm:left-[34%] sm:w-[28%]',
    rightHandClass:
      'right-[4%] bottom-[3%] w-[34%] max-w-[190px] sm:right-[10%] sm:w-[27%]',
  },
  m4a1s: {
    ammo: '20 / 80',
    weaponClass:
      'right-[2%] bottom-[16%] w-[78%] max-w-[465px] sm:right-[6%] sm:w-[66%]',
    weaponTransform:
      'translateZ(84px) rotateY(-20deg) rotateX(7deg) rotateZ(10deg)',
    inspectTransform:
      'translateZ(112px) rotateY(16deg) rotateX(-5deg) rotateZ(-8deg) scale(1.06)',
    leftHandClass:
      'left-[28%] bottom-[14%] w-[36%] max-w-[200px] sm:left-[36%] sm:w-[28%]',
    rightHandClass:
      'right-[4%] bottom-[3%] w-[34%] max-w-[190px] sm:right-[10%] sm:w-[27%]',
  },
  awp: {
    ammo: '5 / 30',
    weaponClass:
      'right-[0%] bottom-[16%] w-[82%] max-w-[485px] sm:right-[4%] sm:w-[70%]',
    weaponTransform:
      'translateZ(86px) rotateY(-22deg) rotateX(6deg) rotateZ(9deg)',
    inspectTransform:
      'translateZ(112px) rotateY(15deg) rotateX(-5deg) rotateZ(-7deg) scale(1.05)',
    leftHandClass:
      'left-[28%] bottom-[14%] w-[36%] max-w-[200px] sm:left-[36%] sm:w-[28%]',
    rightHandClass:
      'right-[4%] bottom-[3%] w-[34%] max-w-[190px] sm:right-[10%] sm:w-[27%]',
  },
  deagle: {
    ammo: '7 / 35',
    weaponClass:
      'right-[16%] bottom-[24%] w-[50%] max-w-[295px] sm:right-[20%] sm:w-[40%]',
    weaponTransform:
      'translateZ(82px) rotateY(-15deg) rotateX(7deg) rotateZ(6deg)',
    inspectTransform:
      'translateZ(108px) rotateY(22deg) rotateX(-6deg) rotateZ(-12deg) scale(1.08)',
    leftHandClass:
      'left-[24%] bottom-[8%] w-[36%] max-w-[200px] sm:left-[31%] sm:w-[28%]',
    rightHandClass:
      'right-[8%] bottom-[6%] w-[34%] max-w-[190px] sm:right-[14%] sm:w-[27%]',
  },
  usps: {
    ammo: '12 / 24',
    weaponClass:
      'right-[14%] bottom-[24%] w-[54%] max-w-[315px] sm:right-[18%] sm:w-[43%]',
    weaponTransform:
      'translateZ(82px) rotateY(-15deg) rotateX(7deg) rotateZ(6deg)',
    inspectTransform:
      'translateZ(108px) rotateY(22deg) rotateX(-6deg) rotateZ(-12deg) scale(1.08)',
    leftHandClass:
      'left-[24%] bottom-[8%] w-[36%] max-w-[200px] sm:left-[31%] sm:w-[28%]',
    rightHandClass:
      'right-[8%] bottom-[6%] w-[34%] max-w-[190px] sm:right-[14%] sm:w-[27%]',
  },
  glock: {
    ammo: '20 / 120',
    weaponClass:
      'right-[16%] bottom-[24%] w-[48%] max-w-[285px] sm:right-[20%] sm:w-[39%]',
    weaponTransform:
      'translateZ(82px) rotateY(-15deg) rotateX(7deg) rotateZ(6deg)',
    inspectTransform:
      'translateZ(108px) rotateY(22deg) rotateX(-6deg) rotateZ(-12deg) scale(1.08)',
    leftHandClass:
      'left-[24%] bottom-[8%] w-[36%] max-w-[200px] sm:left-[31%] sm:w-[28%]',
    rightHandClass:
      'right-[8%] bottom-[6%] w-[34%] max-w-[190px] sm:right-[14%] sm:w-[27%]',
  },
};

const WEAR_SHORT: Record<string, string> = {
  'Factory New': 'FN',
  'Minimal Wear': 'MW',
  'Field-Tested': 'FT',
  'Well-Worn': 'WW',
  'Battle-Scarred': 'BS',
  Vanilla: 'Vanilla',
};

function MapSilhouetteBackdrop({
  mapId,
  color,
}: {
  mapId: MapPresetId;
  color: string;
}) {
  if (mapId === 'studio') return null;

  return (
    <svg
      viewBox="0 0 800 360"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
      aria-hidden="true"
    >
      {mapId === 'mirage' || mapId === 'dust2' ? (
        <>
          <path
            d="M0 110 L210 155 L210 285 L0 330 Z"
            fill={color}
          />
          <path
            d="M800 95 L575 150 L575 285 L800 335 Z"
            fill={color}
          />
          <rect x="275" y="185" width="95" height="75" rx="3" fill={color} />
          <rect x="445" y="200" width="75" height="60" rx="3" fill={color} />
          <path
            d="M210 155 Q275 120 340 155 L340 260 L210 260 Z"
            fill={color}
            opacity="0.55"
          />
        </>
      ) : mapId === 'nuke' ? (
        <>
          <path d="M0 70 L230 140 L230 290 L0 340 Z" fill={color} />
          <path d="M800 70 L570 140 L570 290 L800 340 Z" fill={color} />
          <rect x="305" y="125" width="190" height="145" rx="8" fill={color} opacity="0.65" />
          <line x1="0" y1="65" x2="800" y2="65" stroke={color} strokeWidth="10" />
        </>
      ) : (
        <>
          <path d="M0 90 L225 150 L225 290 L0 335 Z" fill={color} />
          <path d="M800 90 L575 150 L575 290 L800 335 Z" fill={color} />
          <rect x="260" y="175" width="75" height="90" fill={color} opacity="0.65" />
          <rect x="465" y="175" width="75" height="90" fill={color} opacity="0.65" />
        </>
      )}
    </svg>
  );
}

export function InGamePreviewStudio({
  activePackage,
}: InGamePreviewStudioProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [activeSlot, setActiveSlot] = useState<SlotType>('knife');
  const [mapId, setMapId] = useState<MapPresetId>('mirage');
  const [viewMode, setViewMode] = useState<PreviewViewMode>('character');
  const [agentSleeve, setAgentSleeve] = useState<AgentSleeveId>('ct');
  const [handSide, setHandSide] = useState<HandSide>('right');
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [isInspectingAnim, setIsInspectingAnim] = useState(false);
  const [autoInspect, setAutoInspect] = useState(true);
  const [pointerTilt, setPointerTilt] = useState<{ x: number; y: number } | null>(
    null
  );
  const [autoTilt, setAutoTilt] = useState<{ x: number; y: number }>({
    x: 1.5,
    y: -4,
  });

  // Fallback to AK-47 automatically if activeSlot is null (e.g. 7-weapon low-budget mode)
  const effectiveSlot: SlotType = activePackage.slots[activeSlot]
    ? activeSlot
    : activePackage.slots.ak47
      ? 'ak47'
      : 'knife';

  const activeItem: RecommendedSlotItem | null =
    activePackage.slots[effectiveSlot] ?? null;
  const gloveItem: RecommendedSlotItem | null = activePackage.slots.gloves;
  const mapPreset =
    MAP_PRESETS.find((m) => m.id === mapId) ?? MAP_PRESETS[0];
  const rig = CHARACTER_RIGS[effectiveSlot] ?? CHARACTER_RIGS.ak47;
  const sleeve = AGENT_SLEEVES[agentSleeve];

  useEffect(() => {
    if (!autoInspect || pointerTilt !== null || collapsed) return;
    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const ampX = viewMode === 'character' ? 1.8 : 4.5;
      const ampY = viewMode === 'character' ? 3.2 : 9.5;
      setAutoTilt({
        x: Math.sin(t * 1.3) * ampX,
        y: Math.cos(t * 0.9) * ampY,
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoInspect, pointerTilt, collapsed, viewMode]);

  useEffect(() => {
    if (!isInspectingAnim) return;
    const timer = setTimeout(() => setIsInspectingAnim(false), 2600);
    return () => clearTimeout(timer);
  }, [isInspectingAnim]);

  const tilt = pointerTilt ?? (autoInspect ? autoTilt : { x: 0, y: 0 });
  const sheenPercent = Math.round(50 + tilt.y * 2.5);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const scaleX = viewMode === 'character' ? 5 : 10;
    const scaleY = viewMode === 'character' ? 7 : 14;
    setPointerTilt({
      x: Number((-ny * scaleX).toFixed(2)),
      y: Number((nx * scaleY).toFixed(2)),
    });
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0D111A]/95 shadow-2xl">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md border border-sky-500/35 bg-sky-500/15 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
            CS2 POV · 3D
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-100">
              Oyun İçi Önizleme Stüdyosu
            </h2>
            <p className="text-[11px] text-slate-400">
              Karakter elinde FPS bakış açısıyla eldiven ve silah uyumunu inceleyin
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3-Mode View Switcher */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/90 p-0.5">
            {(
              [
                { id: 'character', label: 'Karakter Elinde' },
                { id: 'showcase', label: 'Vitrin (3D)' },
                { id: 'inspect', label: 'Yakın İnceleme' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  viewMode === mode.id
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
          >
            {collapsed ? 'Önizlemeyi Aç' : 'Gizle'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-3 p-4">
          {/* Top Controls: Map Atmosphere + Character/View Options */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {MAP_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setMapId(preset.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    mapId === preset.id
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {viewMode === 'character' && (
                <>
                  {/* Agent Sleeve Selector */}
                  <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                    {(['ct', 't', 'sleeveless'] as const).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAgentSleeve(id)}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                          agentSleeve === id
                            ? 'bg-sky-500/25 text-sky-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {AGENT_SLEEVES[id].label}
                      </button>
                    ))}
                  </div>

                  {/* Hand Side Toggle */}
                  <button
                    type="button"
                    onClick={() =>
                      setHandSide((s) => (s === 'right' ? 'left' : 'right'))
                    }
                    className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                  >
                    {handSide === 'right' ? 'Sağ El' : 'Sol El'}
                  </button>

                  {/* Crosshair Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowCrosshair((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      showCrosshair
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    Crosshair
                  </button>

                  {/* F: Inspect Trigger */}
                  <button
                    type="button"
                    onClick={() => setIsInspectingAnim((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                      isInspectingAnim
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-slate-700/80 bg-slate-900 text-amber-300 hover:border-amber-500/50'
                    }`}
                  >
                    F: İncele
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setAutoInspect((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  autoInspect
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                {autoInspect
                  ? 'Otomatik İncele: Açık'
                  : 'Otomatik İncele: Kapalı'}
              </button>
            </div>
          </div>

          {/* Interactive 3D Perspective Viewport */}
          <div
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setPointerTilt(null)}
            className="relative h-[340px] w-full select-none overflow-hidden rounded-2xl border border-slate-700/70 sm:h-[420px]"
            style={{
              background: mapPreset.skyBg,
              perspective: '1100px',
            }}
          >
            {mapPreset.backgroundImage ? (
              <>
                {/* Photorealistic In-Game Map Backdrop */}
                <img
                  src={mapPreset.backgroundImage}
                  alt={mapPreset.label}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out"
                  style={{
                    transform: `scale(1.08) translate(${-tilt.y * 1.1}px, ${tilt.x * 1.1}px)`,
                  }}
                />

                {/* Subtle Studio Dimming Only Outside Character POV */}
                {viewMode !== 'character' && (
                  <div className="pointer-events-none absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]" />
                )}

                {/* Gentle Skin-Tone Ambient Glow Over Map */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 28% 72%, ${
                      gloveItem?.primaryHex ?? '#64748b'
                    }1E 0%, transparent 45%), radial-gradient(circle at 64% 48%, ${
                      activeItem?.primaryHex ?? '#f59e0b'
                    }24 0%, transparent 65%)`,
                  }}
                />

                {/* Soft Edge Vignette */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_58%,rgba(5,7,11,0.32)_100%)]" />
              </>
            ) : (
              <>
                {/* Map Architectural Silhouette Backdrop */}
                <MapSilhouetteBackdrop
                  mapId={mapPreset.id}
                  color={mapPreset.silhouetteColor}
                />

                {/* 3D Perspective Floor Grid */}
                <div
                  className="pointer-events-none absolute inset-x-[-20%] bottom-[-25%] h-[65%]"
                  style={{
                    transform: `rotateX(72deg) translateY(${tilt.x * 1.5}px)`,
                    transformOrigin: 'center bottom',
                    backgroundImage: `linear-gradient(to right, ${mapPreset.floorTint} 1px, transparent 1px), linear-gradient(to bottom, ${mapPreset.floorTint} 1px, transparent 1px)`,
                    backgroundSize: '42px 42px',
                    maskImage:
                      'linear-gradient(to top, rgba(0,0,0,0.85) 10%, transparent 95%)',
                  }}
                />

                {/* Dual Dominant Color Ambient Glow */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 28% 72%, ${
                      gloveItem?.primaryHex ?? '#64748b'
                    }3A 0%, transparent 48%), radial-gradient(circle at 64% 48%, ${
                      activeItem?.primaryHex ?? '#f59e0b'
                    }40 0%, ${mapPreset.horizonGlow} 42%, transparent 72%)`,
                  }}
                />

                {/* Vignette */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_45%,rgba(5,7,11,0.75)_100%)]" />
              </>
            )}

            {/* Top HUD Row */}
            <div className="pointer-events-none absolute top-3 left-3 z-20 flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 text-[11px] backdrop-blur">
              <span className="font-mono font-bold text-amber-300">
                {mapPreset.label.toUpperCase()}
              </span>
              <span className="hidden text-slate-500 sm:inline">·</span>
              <span className="hidden text-slate-300 sm:inline">
                Fare ile bakış açısını oynatın
              </span>
            </div>

            {viewMode === 'character' && (
              <div className="pointer-events-none absolute top-3 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-lg border border-white/10 bg-slate-950/75 px-3 py-1 font-mono text-[11px] backdrop-blur md:flex">
                <span className="font-bold text-sky-400">CT 8</span>
                <span className="text-slate-400">|</span>
                <span className="font-semibold text-slate-100">1:42</span>
                <span className="text-slate-400">|</span>
                <span className="font-bold text-amber-400">7 T</span>
              </div>
            )}

            {activeItem && (
              <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[11px] backdrop-blur">
                {gloveItem && (
                  <div className="flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/40"
                      style={{ backgroundColor: gloveItem.primaryHex }}
                    />
                    <span className="text-slate-400">↔</span>
                  </div>
                )}
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/40"
                  style={{ backgroundColor: activeItem.primaryHex }}
                />
                <span className="font-semibold text-emerald-300">
                  %{Math.round(
                    gloveItem
                      ? activeItem.gloveSynergyScore
                      : activeItem.paletteScore
                  )}{' '}
                  {gloveItem ? 'Eldiven Sinerjisi' : 'Palet Uyumu'}
                </span>
              </div>
            )}

            {/* CS2 Tactical Crosshair */}
            {viewMode === 'character' && showCrosshair && (
              <div
                className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                <span className="absolute -top-2.5 left-1/2 h-1.5 w-[2px] -translate-x-1/2 bg-[#22ff55] shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                <span className="absolute top-1 left-1/2 h-1.5 w-[2px] -translate-x-1/2 bg-[#22ff55] shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                <span className="absolute top-1/2 -left-2.5 h-[2px] w-1.5 -translate-y-1/2 bg-[#22ff55] shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                <span className="absolute top-1/2 left-1 h-[2px] w-1.5 -translate-y-1/2 bg-[#22ff55] shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
              </div>
            )}

            {/* VIEWMODE: CHARACTER POV */}
            {viewMode === 'character' ? (
              <div
                className="relative h-full w-full"
                style={{
                  transform: handSide === 'left' ? 'scaleX(-1)' : 'none',
                }}
              >
                <div
                  className="relative h-full w-full transition-transform duration-300 ease-out"
                  style={{
                    transformStyle: 'preserve-3d',
                    transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                  }}
                >
                  {/* Active Weapon or Knife Layer */}
                  {activeItem && (
                    <div
                      key={`char-${effectiveSlot}-${activeItem.skinId}-${activeItem.wear}`}
                      className={`pointer-events-none absolute z-10 transition-all duration-500 ease-out ${rig.weaponClass}`}
                      style={{
                        transform: isInspectingAnim
                          ? rig.inspectTransform
                          : rig.weaponTransform,
                      }}
                    >
                      <img
                        src={activeItem.imageUrl}
                        alt={activeItem.name}
                        className="h-auto w-full object-contain drop-shadow-[0_26px_32px_rgba(0,0,0,0.9)]"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 mix-blend-screen opacity-25"
                        style={{
                          background: `linear-gradient(115deg, transparent ${Math.max(
                            15,
                            sheenPercent - 15
                          )}%, ${mapPreset.ambientLight} ${sheenPercent}%, transparent ${Math.min(
                            85,
                            sheenPercent + 15
                          )}%)`,
                          maskImage:
                            'radial-gradient(ellipse at center, black 30%, transparent 70%)',
                        }}
                      />
                    </div>
                  )}

                  {/* Left Gloved Support Hand + Agent Forearm */}
                  {gloveItem && (
                    <div
                      className={`pointer-events-none absolute z-20 transition-all duration-500 ${rig.leftHandClass}`}
                      style={{
                        transform: isInspectingAnim
                          ? 'translateZ(125px) rotate(-14deg) translateY(8px)'
                          : 'translateZ(105px) rotate(-10deg)',
                      }}
                    >
                      {/* Forearm Sleeve */}
                      <div
                        className="absolute -bottom-8 -left-10 h-16 w-40 -rotate-[26deg] rounded-r-full border-t border-white/10 shadow-2xl"
                        style={{ background: sleeve.bg }}
                      >
                        <div
                          className="absolute top-0 right-1 bottom-0 w-3 rounded-r-full opacity-75"
                          style={{ backgroundColor: sleeve.cuff }}
                        />
                      </div>
                      {/* Dorsal Glove Cutout */}
                      <img
                        src={gloveItem.imageUrl}
                        alt={`${gloveItem.name} Sol El`}
                        className="relative h-auto w-full object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,0.9)]"
                        style={{
                          clipPath: 'polygon(0 0, 58% 0, 48% 100%, 0 100%)',
                          maskImage:
                            'linear-gradient(to right, black 42%, transparent 57%)',
                        }}
                      />
                    </div>
                  )}

                  {/* Right Gloved Grip Hand + Agent Forearm */}
                  {gloveItem && (
                    <div
                      className={`pointer-events-none absolute z-20 transition-all duration-500 ${rig.rightHandClass}`}
                      style={{
                        transform: isInspectingAnim
                          ? 'translateZ(132px) rotate(12deg) translate(-12px, -6px)'
                          : 'translateZ(112px) rotate(8deg)',
                      }}
                    >
                      {/* Forearm Sleeve */}
                      <div
                        className="absolute -right-10 -bottom-8 h-16 w-44 rotate-[28deg] rounded-l-full border-t border-white/10 shadow-2xl"
                        style={{ background: sleeve.bg }}
                      >
                        <div
                          className="absolute top-0 bottom-0 left-1 w-3 rounded-l-full opacity-75"
                          style={{ backgroundColor: sleeve.cuff }}
                        />
                      </div>
                      {/* Mirrored Dorsal Glove Grip */}
                      <img
                        src={gloveItem.imageUrl}
                        alt={`${gloveItem.name} Sağ El`}
                        className="relative h-auto w-full object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,0.9)]"
                        style={{
                          transform: 'scaleX(-1)',
                          clipPath: 'polygon(0 0, 58% 0, 48% 100%, 0 100%)',
                          maskImage:
                            'linear-gradient(to right, black 42%, transparent 57%)',
                        }}
                      />
                    </div>
                  )}

                  {!gloveItem && (
                    <div className="pointer-events-none absolute bottom-14 left-4 z-20 rounded-lg border border-slate-700/70 bg-slate-950/75 px-2.5 py-1 text-[11px] text-slate-400">
                      Eldiven Yok (7 Silah Modu)
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* VIEWMODE: SHOWCASE (3D) or INSPECT */
              <div
                className="relative flex h-full w-full items-center justify-center transition-transform duration-150 ease-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                }}
              >
                {gloveItem ? (
                  <div
                    className={`pointer-events-none absolute transition-all duration-300 ${
                      viewMode === 'showcase'
                        ? 'bottom-3 left-2 w-[48%] max-w-[260px] sm:bottom-4 sm:left-6 sm:w-[40%]'
                        : 'bottom-6 left-4 w-[38%] max-w-[210px] opacity-90'
                    }`}
                    style={{
                      transform:
                        viewMode === 'showcase'
                          ? 'translateZ(35px) rotate(-6deg)'
                          : 'translateZ(25px) rotate(-3deg)',
                    }}
                  >
                    <img
                      src={gloveItem.imageUrl}
                      alt={gloveItem.name}
                      className="h-auto w-full object-contain drop-shadow-[0_22px_28px_rgba(0,0,0,0.85)]"
                    />
                  </div>
                ) : (
                  <div className="pointer-events-none absolute bottom-12 left-4 rounded-lg border border-slate-700/70 bg-slate-950/75 px-2.5 py-1 text-[11px] text-slate-400">
                    Eldiven Yok (7 Silah Modu)
                  </div>
                )}

                {activeItem && (
                  <div
                    key={`${effectiveSlot}-${activeItem.skinId}-${activeItem.wear}`}
                    className={`pointer-events-none relative flex items-center justify-center transition-all duration-300 ${
                      viewMode === 'showcase'
                        ? 'ml-12 mb-4 w-[66%] max-w-[400px] sm:ml-24 sm:w-[60%]'
                        : 'w-[74%] max-w-[460px] scale-105'
                    }`}
                    style={{
                      transform:
                        viewMode === 'showcase'
                          ? 'translateZ(80px) rotate(-4deg)'
                          : 'translateZ(95px) rotate(0deg)',
                    }}
                  >
                    <img
                      src={activeItem.imageUrl}
                      alt={activeItem.name}
                      className="max-h-[210px] w-full object-contain drop-shadow-[0_28px_36px_rgba(0,0,0,0.88)] sm:max-h-[250px]"
                    />
                    <div
                      className="absolute inset-0 rounded-full mix-blend-screen opacity-35"
                      style={{
                        background: `linear-gradient(115deg, transparent ${Math.max(
                          10,
                          sheenPercent - 18
                        )}%, ${mapPreset.ambientLight} ${sheenPercent}%, transparent ${Math.min(
                          90,
                          sheenPercent + 18
                        )}%)`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Bottom HUD / Info Overlay */}
            {activeItem && (
              <div className="pointer-events-none absolute right-3 bottom-3 left-3 z-30 flex flex-wrap items-end justify-between gap-2">
                {viewMode === 'character' ? (
                  <>
                    {/* CS2 Bottom-Left HP & Armor */}
                    <div className="hidden items-center gap-3 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-1.5 font-mono text-xs backdrop-blur sm:flex">
                      <span className="font-bold text-slate-100">
                        <span className="text-emerald-400">+</span> 100
                      </span>
                      <span className="text-slate-600">|</span>
                      <span className="font-semibold text-sky-300">🛡 100</span>
                    </div>

                    {/* CS2 Bottom-Right Active Skin + Ammo */}
                    <div className="ml-auto flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1.5 backdrop-blur">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-xs font-bold text-slate-100">
                            {activeItem.name}
                          </span>
                          <span className="rounded border border-slate-600/80 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                            {WEAR_SHORT[activeItem.wear] ?? activeItem.wear}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          <span className="font-mono font-semibold text-amber-400">
                            {activeItem.priceTRY.toLocaleString('tr-TR', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            ₺
                          </span>
                          {gloveItem && (
                            <span className="hidden sm:inline">
                              {' '}
                              · {gloveItem.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="border-l border-slate-700/80 pl-3 font-mono text-sm font-bold text-slate-100">
                        {rig.ammo}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1.5 backdrop-blur">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-xs font-bold text-slate-100 sm:text-sm">
                          {activeItem.name}
                        </span>
                        {activeItem.phase && (
                          <span className="rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300">
                            {activeItem.phase}
                          </span>
                        )}
                        <span className="rounded border border-slate-600/80 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          {WEAR_SHORT[activeItem.wear] ?? activeItem.wear}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-mono font-semibold text-amber-400">
                          {activeItem.priceTRY.toLocaleString('tr-TR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          ₺
                        </span>
                        {gloveItem && (
                          <span>
                            · Eldiven:{' '}
                            <strong className="text-slate-200">
                              {gloveItem.name}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="hidden rounded-md border border-white/10 bg-slate-950/75 px-2 py-1 text-[10px] text-slate-400 sm:inline-block">
                      2.5D/3D Perspektif Önizleme
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Bottom Quick Slot Switcher (CS2 Weapon Keys) */}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {EQUIP_SLOTS.map(({ slot, hotkey, label }) => {
              const slotItem = activePackage.slots[slot];
              const isSelected = effectiveSlot === slot;
              const disabled = !slotItem;
              return (
                <button
                  key={`preview-slot-${slot}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveSlot(slot)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition disabled:cursor-not-allowed disabled:opacity-35 ${
                    isSelected
                      ? 'border-amber-500/70 bg-amber-500/15 shadow-[0_0_15px_rgba(245,158,11,0.18)]'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex w-full items-center justify-between px-1 text-[9px] font-mono text-slate-500">
                    <span>[{hotkey}]</span>
                    {slotItem && (
                      <span
                        className="h-2 w-2 rounded-full border border-white/30"
                        style={{ backgroundColor: slotItem.primaryHex }}
                      />
                    )}
                  </div>
                  {slotItem ? (
                    <img
                      src={slotItem.imageUrl}
                      alt={slotItem.name}
                      className="h-8 w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-8 items-center text-[10px] text-slate-600">
                      —
                    </div>
                  )}
                  <span
                    className={`truncate text-[10px] font-semibold ${
                      isSelected ? 'text-amber-200' : 'text-slate-300'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
