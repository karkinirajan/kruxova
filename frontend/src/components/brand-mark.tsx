import React from "react";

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
      <circle cx="32" cy="32" r="20" stroke="var(--primary-ink)" strokeOpacity="0.35" strokeWidth="2.4" />
      <circle cx="32" cy="32" r="12.5" stroke="var(--primary-ink)" strokeOpacity="0.72" strokeWidth="2.4" />
      <path
        d="M32 10V54M10 32H54"
        stroke="var(--primary-ink)"
        strokeOpacity="0.28"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="32" cy="12" r="3.8" fill="var(--accent)" />
      <circle cx="52" cy="32" r="3.2" fill="var(--primary-ink)" />
      <circle cx="32" cy="52" r="3.2" fill="var(--primary-ink)" />
      <circle cx="12" cy="32" r="3.2" fill="var(--accent)" />
      <circle cx="32" cy="32" r="4.8" fill="var(--primary-ink)" />
    </svg>
  );
}
