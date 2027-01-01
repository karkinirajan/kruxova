import React from "react";

/**
 * Kruxova geometric Crossover emblem: intersecting diagonal ribbons in primary teal
 * and terracotta accent meeting at a central data nexus.
 */
export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="var(--primary)" />
      <path
        d="M16 16L48 48"
        stroke="var(--primary-ink)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M48 16L16 48"
        stroke="var(--accent)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M26 26L38 38"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="32" cy="32" r="5" fill="var(--primary-ink)" />
    </svg>
  );
}
