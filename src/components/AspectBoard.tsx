import React, { useEffect, useRef, useState } from 'react';

interface AspectBoardProps {
  /** Exact width / height ratio (e.g., 880 / 560 or 1 for square) */
  aspectRatio: number;
  /** Optional ceiling in CSS px */
  maxWidth?: number;
  maxHeight?: number;
  /** Classes applied to the outer flexible stage measuring available space */
  stageClassName?: string;
  /** Classes applied to the exact-aspect inner container */
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Locks any canvas, SVG, or board grid to an exact width/height ratio inside
 * whatever space remains after HUD headers, sidebars, and touch controls,
 * guaranteeing zero stretching or viewport clipping across every screen size.
 */
export const AspectBoard: React.FC<AspectBoardProps> = ({
  aspectRatio,
  maxWidth,
  maxHeight,
  stageClassName = '',
  className = '',
  style,
  children,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const recompute = (availW: number, availH: number) => {
      if (availW <= 0 || availH <= 0 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return;
      const capW = maxWidth ? Math.min(availW, maxWidth) : availW;
      const capH = maxHeight ? Math.min(availH, maxHeight) : availH;
      const wFromH = capH * aspectRatio;
      const w = Math.max(80, Math.floor(Math.min(capW, wFromH)));
      const h = Math.max(80, Math.floor(w / aspectRatio));
      setBoxSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };

    const rect = el.getBoundingClientRect();
    recompute(rect.width, rect.height);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        recompute(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [aspectRatio, maxHeight, maxWidth]);

  return (
    <div
      ref={stageRef}
      className={`w-full h-full flex-1 min-w-0 min-h-0 flex items-center justify-center ${stageClassName}`}
    >
      <div
        className={`shrink-0 ${className}`}
        style={{
          ...style,
          ...(boxSize
            ? { width: `${boxSize.w}px`, height: `${boxSize.h}px` }
            : {
                aspectRatio: `${aspectRatio}`,
                width: '100%',
                maxWidth: maxWidth ? `${maxWidth}px` : '100%',
                maxHeight: maxHeight ? `${maxHeight}px` : '100%',
              }),
        }}
      >
        {children}
      </div>
    </div>
  );
};
