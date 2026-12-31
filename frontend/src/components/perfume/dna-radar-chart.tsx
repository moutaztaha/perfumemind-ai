'use client';

import type { PerfumeDNA } from '@/types/perfume';

interface DNARadarChartProps {
  dna: PerfumeDNA;
  size?: number;
}

const DNA_DIMENSIONS: { key: keyof PerfumeDNA; label: string; labelAr: string }[] = [
  { key: 'freshness', label: 'Freshness', labelAr: 'الانتعاش' },
  { key: 'aquatic', label: 'Aquatic', labelAr: 'مائي' },
  { key: 'citrus', label: 'Citrus', labelAr: 'حمضي' },
  { key: 'woody', label: 'Woody', labelAr: 'خشبي' },
  { key: 'sweetness', label: 'Sweetness', labelAr: 'حلاوة' },
  { key: 'masculinity', label: 'Masculinity', labelAr: 'ذكوري' },
  { key: 'summer', label: 'Summer', labelAr: 'صيفي' },
  { key: 'office', label: 'Office', labelAr: 'مكتبي' },
  { key: 'luxuryFeel', label: 'Luxury', labelAr: 'فاخر' },
];

function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

export function DNARadarChart({ dna, size = 300 }: DNARadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const maxRadius = size * 0.35;
  const labelRadius = size * 0.45;
  const numDimensions = DNA_DIMENSIONS.length;
  const angleStep = 360 / numDimensions;

  // Generate grid circles
  const gridLevels = [0.2, 0.4, 0.6, 0.8, 1.0];

  // Generate data polygon points
  const dataPoints = DNA_DIMENSIONS.map((dim, i) => {
    const value = dna[dim.key] ?? 0;
    const angle = i * angleStep;
    return polarToCartesian(cx, cy, maxRadius * value, angle);
  });

  const dataPath = dataPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      className="w-full max-w-[300px] h-auto"
      role="img"
      aria-label="Perfume DNA radar chart showing scent dimensions"
    >
      {/* Grid circles */}
      {gridLevels.map((level) => {
        const points = Array.from({ length: numDimensions }, (_, i) => {
          const angle = i * angleStep;
          return polarToCartesian(cx, cy, maxRadius * level, angle);
        });
        const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
        return (
          <path
            key={level}
            d={path}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
        );
      })}

      {/* Axis lines */}
      {DNA_DIMENSIONS.map((_, i) => {
        const angle = i * angleStep;
        const end = polarToCartesian(cx, cy, maxRadius, angle);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={end.x}
            y2={end.y}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        );
      })}

      {/* Data polygon */}
      <path
        d={dataPath}
        fill="rgba(139, 61, 255, 0.2)"
        stroke="rgba(139, 61, 255, 0.8)"
        strokeWidth="2"
      />

      {/* Data points */}
      {dataPoints.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="3"
          fill="rgba(139, 61, 255, 1)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="1"
        />
      ))}

      {/* Labels */}
      {DNA_DIMENSIONS.map((dim, i) => {
        const angle = i * angleStep;
        const pos = polarToCartesian(cx, cy, labelRadius, angle);
        return (
          <text
            key={dim.key}
            x={pos.x}
            y={pos.y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-foreground-muted text-[10px]"
            fontSize="10"
          >
            {dim.label}
          </text>
        );
      })}
    </svg>
  );
}
