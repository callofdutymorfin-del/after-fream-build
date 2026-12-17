import React, { useId } from 'react';
import { buildSparklinePaths } from '../../utils/appLogic';

export interface SparklineChartProps {
  primarySeries: readonly number[];
  secondarySeries?: readonly number[];
  height?: number;
  width?: number;
  className?: string;
  ariaLabel?: string;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  primarySeries,
  secondarySeries = [],
  height = 34,
  width = 220,
  className = '',
  ariaLabel = 'Performance telemetry sparkline',
}) => {
  const uid = useId().replace(/:/g, '');
  const strokeGradId = `af-spark-stroke-${uid}`;
  const fillGradId = `af-spark-fill-${uid}`;
  const secondaryStrokeId = `af-spark-sec-${uid}`;

  const primary = buildSparklinePaths(primarySeries, width, height, 4);
  const hasSecondary = secondarySeries.length > 0;
  const secondary = hasSecondary ? buildSparklinePaths(secondarySeries, width, height, 4) : null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={`w-full overflow-visible ${className}`}
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={strokeGradId} x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333FF" />
          <stop offset="52%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#536DFF" />
        </linearGradient>
        <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333FF" stopOpacity={primary.isBaseline ? 0.16 : 0.42} />
          <stop offset="65%" stopColor="#536DFF" stopOpacity={primary.isBaseline ? 0.08 : 0.18} />
          <stop offset="100%" stopColor="#080812" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={secondaryStrokeId} x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#536DFF" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#A855F7" stopOpacity="0.65" />
        </linearGradient>
      </defs>

      {/* Subtle horizontal grid hairline */}
      <line
        x1="0"
        y1={height - 4}
        x2={width}
        y2={height - 4}
        stroke="rgba(165, 162, 189, 0.12)"
        strokeWidth="1"
      />

      {/* Area fill */}
      <path d={primary.areaPath} fill={`url(#${fillGradId})`} />

      {/* Secondary series if present */}
      {secondary && (
        <path
          d={secondary.linePath}
          fill="none"
          stroke={`url(#${secondaryStrokeId})`}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Primary stroke (glowing flat baseline when no live telemetry) */}
      <path
        d={primary.linePath}
        fill="none"
        stroke={`url(#${strokeGradId})`}
        strokeWidth={primary.isBaseline ? 1.5 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={primary.isBaseline ? 0.72 : 1}
      />
    </svg>
  );
};
