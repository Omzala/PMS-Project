import React from "react"
import { cn } from "../../utils"

interface AnimatedCircularProgressBarProps {
  max?: number
  min?: number
  value?: number
  gaugePrimaryColor?: string
  gaugeSecondaryColor?: string
  size?: number
  strokeWidth?: number
  showLabel?: boolean
  className?: string
}

export function AnimatedCircularProgressBar({
  max = 100,
  min = 0,
  value = 0,
  gaugePrimaryColor = "#4f46e5",
  gaugeSecondaryColor = "#e5e7eb",
  size = 64,
  strokeWidth = 8,
  showLabel = true,
  className,
}: AnimatedCircularProgressBarProps) {
  const clamp = (val: number) => {
    if (!Number.isFinite(val)) return 0
    return Math.min(max, Math.max(min, val))
  }

  const safeValue = clamp(Number(value))
  const circleSize = size
  const radius = Math.max(1, (circleSize - strokeWidth) / 2)
  const circumference = 2 * Math.PI * radius
  const percentPx = circumference / 100
  const currentPercent = Math.round(((safeValue - min) / (max - min)) * 100)

  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center",
        className
      )}
      style={
        {
          "--circle-size": `${circleSize}px`,
          "--circumference": circumference,
          "--percent-to-px": `${percentPx}px`,
          "--gap-percent": "5",
          "--offset-factor": "0",
          "--transition-length": "1s",
          "--transition-step": "200ms",
          "--delay": "0s",
          "--percent-to-deg": "3.6deg",
          transform: "translateZ(0)",
        } as React.CSSProperties
      }
    >
      <svg
        fill="none"
        width={circleSize}
        height={circleSize}
        viewBox={`0 0 ${circleSize} ${circleSize}`}
        style={{ minWidth: circleSize, minHeight: circleSize }}
      >
        <circle
          cx={circleSize / 2}
          cy={circleSize / 2}
          r={radius}
          strokeWidth={strokeWidth}
          stroke={gaugeSecondaryColor}
          strokeDasharray={circumference}
          strokeDashoffset={0}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={circleSize / 2}
          cy={circleSize / 2}
          r={radius}
          strokeWidth={strokeWidth}
          stroke={gaugePrimaryColor}
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (currentPercent / 100) * circumference}
          // strokeDashoffset="0"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="opacity-100"
          style={{
            transform: "rotate(-90deg)",
            transformOrigin: "50% 50%",
            transition: "stroke-dashoffset 0.3s ease",
          }}
        />
      </svg>
      {showLabel && (
        <span className="absolute inset-0 flex items-center justify-center text-gray-900 text-base font-semibold">
          {currentPercent}
        </span>
      )}
    </div>
  )
}
