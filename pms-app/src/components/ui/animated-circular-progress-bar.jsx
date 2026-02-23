import React from 'react';

const clampPercent = (value = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(100, Math.max(0, numeric));
};

// Lightweight circular progress bar with smooth animation
export const AnimatedCircularProgressBar = ({
  value = 0,
  size = 20,
  strokeWidth = 5,
  trackColor,
  indicatorColor,
  gaugeSecondaryColor,
  gaugePrimaryColor,
  className = '',
}) => {
  const normalized = clampPercent(value);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (normalized / 100) * circumference;

  const resolvedTrackColor = gaugeSecondaryColor || trackColor || '#e5e7eb';
  const resolvedIndicatorColor = gaugePrimaryColor || indicatorColor || '#000000';

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="transform -rotate-90"
        aria-label={`Progress ${normalized}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={resolvedTrackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={resolvedIndicatorColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-300 ease-in-out"
        />
      </svg>
    </div>
  );
};

export default AnimatedCircularProgressBar;
