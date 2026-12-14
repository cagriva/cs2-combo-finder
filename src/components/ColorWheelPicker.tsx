'use client';

import { useMemo, useState } from 'react';
import {
  CENTER_CELL,
  NEUTRAL_CELLS,
  WHEEL_CELLS,
  WHEEL_RINGS,
  WHEEL_SECTORS,
  getCellById,
  getHarmonySectors,
  type PaletteCell,
} from '@/lib/colorWheel';
import type { HarmonyMode } from '@/lib/comboEngine';
import { CloseIcon } from './Icons';

interface ColorWheelPickerProps {
  selectedColorIds: string[];
  harmonyMode: HarmonyMode;
  onChangeColors: (nextIds: string[]) => void;
}

const CX = 180;
const CY = 180;
const CENTER_RADIUS = 30;
const RING_WIDTH = 20;
const OUTER_RADIUS = CENTER_RADIUS + WHEEL_RINGS.length * RING_WIDTH; // 170

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDegFromTop: number
) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeAnnularWedge(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number
): string {
  const p1 = polarToCartesian(cx, cy, outerRadius, startAngle);
  const p2 = polarToCartesian(cx, cy, outerRadius, endAngle);
  const p3 = polarToCartesian(cx, cy, innerRadius, endAngle);
  const p4 = polarToCartesian(cx, cy, innerRadius, startAngle);

  return [
    `M ${p1.x.toFixed(3)} ${p1.y.toFixed(3)}`,
    `A ${outerRadius} ${outerRadius} 0 0 1 ${p2.x.toFixed(3)} ${p2.y.toFixed(3)}`,
    `L ${p3.x.toFixed(3)} ${p3.y.toFixed(3)}`,
    `A ${innerRadius} ${innerRadius} 0 0 0 ${p4.x.toFixed(3)} ${p4.y.toFixed(3)}`,
    'Z',
  ].join(' ');
}

export function ColorWheelPicker({
  selectedColorIds,
  harmonyMode,
  onChangeColors,
}: ColorWheelPickerProps) {
  const [hoveredCell, setHoveredCell] = useState<PaletteCell | null>(null);
  const [limitWarning, setLimitWarning] = useState(false);

  const selectedSet = useMemo(
    () => new Set(selectedColorIds),
    [selectedColorIds]
  );

  const selectedCells = useMemo(
    () =>
      selectedColorIds
        .map((id) => getCellById(id))
        .filter((c): c is PaletteCell => c !== null),
    [selectedColorIds]
  );

  // Highlight harmonic target sectors on the wheel whenever harmonyMode != 'custom'
  const harmonicSectorIds = useMemo(() => {
    const result = new Set<number>();
    if (harmonyMode === 'custom') return result;

    for (const cell of selectedCells) {
      if (cell.sectorId === null) continue;
      const h = getHarmonySectors(cell.sectorId);
      if (harmonyMode === 'monochromatic') {
        h.monochromatic.forEach((s) => result.add(s));
      } else if (harmonyMode === 'analogous') {
        h.analogous.forEach((s) => result.add(s));
      } else if (harmonyMode === 'complementary') {
        result.add(cell.sectorId);
        h.complementary.forEach((s) => result.add(s));
      } else if (harmonyMode === 'split_complementary') {
        result.add(cell.sectorId);
        h.splitComplementary.forEach((s) => result.add(s));
      } else if (harmonyMode === 'triadic') {
        result.add(cell.sectorId);
        h.triadic.forEach((s) => result.add(s));
      }
    }
    return result;
  }, [selectedCells, harmonyMode]);

  function toggleColor(cellId: string) {
    setLimitWarning(false);
    if (selectedSet.has(cellId)) {
      if (selectedColorIds.length <= 1) {
        return; // Keep at least 1 selected color
      }
      onChangeColors(selectedColorIds.filter((id) => id !== cellId));
      return;
    }

    if (selectedColorIds.length >= 4) {
      setLimitWarning(true);
      return;
    }

    onChangeColors([...selectedColorIds, cellId]);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Spektrum Renk Çarkı (16×7)
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          {selectedColorIds.length}/4 seçili
        </span>
      </div>

      {/* Interactive 16x7 SVG Spectrum Wheel */}
      <div className="relative mx-auto flex max-w-[330px] flex-col items-center justify-center rounded-2xl border border-slate-800/80 bg-[#0B0F17] p-3 shadow-inner">
        {hoveredCell && (
          <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-700 bg-slate-950/95 px-2.5 py-1 text-[11px] shadow-lg backdrop-blur">
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-white/40"
              style={{ backgroundColor: hoveredCell.hex }}
            />
            <span className="whitespace-nowrap font-medium text-slate-100">
              {hoveredCell.name}
            </span>
            <span className="font-mono text-amber-300">{hoveredCell.hex}</span>
          </div>
        )}

        <svg
          viewBox="0 0 360 360"
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="16 dilim 7 halka interaktif CS2 spektrum renk çarkı"
        >
          <defs>
            <filter id="wheel-selected-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#ffffff" floodOpacity="0.95" />
            </filter>
          </defs>

          {/* Outer dark framing ring */}
          <circle
            cx={CX}
            cy={CY}
            r={OUTER_RADIUS + 3}
            fill="none"
            stroke="rgba(148, 163, 184, 0.22)"
            strokeWidth={1.5}
          />

          {/* 16x7 Wheel Cells */}
          {WHEEL_CELLS.map((cell) => {
            if (cell.sectorId === null || cell.ringId === null) return null;
            const sector = WHEEL_SECTORS[cell.sectorId];
            const innerR = CENTER_RADIUS + (cell.ringId - 1) * RING_WIDTH;
            const outerR = innerR + RING_WIDTH;
            const pathD = describeAnnularWedge(
              CX,
              CY,
              innerR,
              outerR,
              sector.startAngleDeg,
              sector.endAngleDeg
            );
            const isSelected = selectedSet.has(cell.id);
            const isHovered = hoveredCell?.id === cell.id;

            return (
              <path
                key={cell.id}
                d={pathD}
                fill={cell.hex}
                stroke={isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.82)'}
                strokeWidth={isSelected ? 2.4 : isHovered ? 1.8 : 0.9}
                filter={isSelected ? 'url(#wheel-selected-glow)' : undefined}
                style={{
                  transformOrigin: `${CX}px ${CY}px`,
                  transform: isHovered && !isSelected ? 'scale(1.015)' : 'scale(1)',
                  transition: 'transform 120ms ease, stroke-width 120ms ease',
                  cursor: 'pointer',
                }}
                onMouseEnter={() => setHoveredCell(cell)}
                onMouseLeave={() => setHoveredCell(null)}
                onClick={() => toggleColor(cell.id)}
              >
                <title>{`${cell.name} (${cell.hex})`}</title>
              </path>
            );
          })}

          {/* Center White Circle */}
          <circle
            cx={CX}
            cy={CY}
            r={CENTER_RADIUS}
            fill={CENTER_CELL.hex}
            stroke={
              selectedSet.has(CENTER_CELL.id)
                ? '#F59E0B'
                : 'rgba(255,255,255,0.95)'
            }
            strokeWidth={selectedSet.has(CENTER_CELL.id) ? 3 : 1.5}
            className="cursor-pointer transition-transform duration-150 hover:scale-105"
            style={{ transformOrigin: `${CX}px ${CY}px` }}
            onMouseEnter={() => setHoveredCell(CENTER_CELL)}
            onMouseLeave={() => setHoveredCell(null)}
            onClick={() => toggleColor(CENTER_CELL.id)}
          >
            <title>{`${CENTER_CELL.name} (${CENTER_CELL.hex})`}</title>
          </circle>

          {/* Harmonic Target Sector Overlays */}
          {WHEEL_SECTORS.map((sector) => {
            if (!harmonicSectorIds.has(sector.id)) return null;
            const pathD = describeAnnularWedge(
              CX,
              CY,
              CENTER_RADIUS,
              OUTER_RADIUS,
              sector.startAngleDeg,
              sector.endAngleDeg
            );
            return (
              <path
                key={`harmony-overlay-${sector.id}`}
                d={pathD}
                fill="none"
                stroke="rgba(255, 255, 255, 0.95)"
                strokeWidth={2}
                strokeDasharray="5 3"
                pointerEvents="none"
              />
            );
          })}

          {/* Re-draw Selected Cells on top so their white border stays crisp */}
          {selectedCells.map((cell) => {
            if (cell.kind !== 'wheel' || cell.sectorId === null || cell.ringId === null) {
              return null;
            }
            const sector = WHEEL_SECTORS[cell.sectorId];
            const innerR = CENTER_RADIUS + (cell.ringId - 1) * RING_WIDTH;
            const outerR = innerR + RING_WIDTH;
            const pathD = describeAnnularWedge(
              CX,
              CY,
              innerR,
              outerR,
              sector.startAngleDeg,
              sector.endAngleDeg
            );
            return (
              <path
                key={`selected-ring-${cell.id}`}
                d={pathD}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.8}
                filter="url(#wheel-selected-glow)"
                pointerEvents="none"
              />
            );
          })}
        </svg>

        {harmonyMode !== 'custom' && harmonicSectorIds.size > 0 && (
          <p className="mt-1 text-center text-[11px] text-slate-400">
            Kesikli çizgili dilimler aktif armoni modunun hedeflediği renkleri gösterir.
          </p>
        )}
      </div>

      {/* Auxiliary Neutral Color Chips */}
      <div>
        <div className="mb-1.5 text-[11px] font-medium text-slate-400">
          Çark Dışı Nötr / Metalik Tonlar
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {NEUTRAL_CELLS.map((cell) => {
            const isSelected = selectedSet.has(cell.id);
            const shortLabel =
              cell.id === 'neutral-charcoal'
                ? 'Antrasit'
                : cell.id === 'neutral-silver'
                  ? 'Gri'
                  : cell.id === 'neutral-gold'
                    ? 'Altın'
                    : 'Siyah';
            return (
              <button
                key={cell.id}
                type="button"
                onClick={() => toggleColor(cell.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                    : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:bg-slate-800/80'
                }`}
                title={`${cell.name} (${cell.hex})`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                  style={{ backgroundColor: cell.hex }}
                />
                <span className="truncate">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {limitWarning && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-xs text-amber-200">
          En fazla 4 renk seçebilirsiniz. Yeni renk eklemek için mevcut bir rengi kaldırın.
        </div>
      )}

      {/* Active Selection Pills */}
      <div className="flex flex-wrap gap-1.5">
        {selectedCells.map((cell) => (
          <div
            key={`pill-${cell.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
          >
            <span
              className="h-3 w-3 rounded-full border border-white/40"
              style={{ backgroundColor: cell.hex }}
            />
            <span className="max-w-[130px] truncate">{cell.name}</span>
            <span className="font-mono text-[10px] text-slate-400">
              {cell.hex}
            </span>
            {selectedCells.length > 1 && (
              <button
                type="button"
                onClick={() => toggleColor(cell.id)}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                aria-label={`${cell.name} rengini kaldır`}
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
