import { useId } from "react";

/**
 * AI Tutor coral cube. An isometric graduation box built from the same warm
 * palette as the product, so it works on dark and light surfaces.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  const uid = useId().replaceAll(":", "");
  const id = (name: string) => `${uid}-${name}`;

  return (
    <svg className={className} viewBox="0 0 44 44" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id("top")} x1="6" y1="4" x2="38" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC9B6" />
          <stop offset=".5" stopColor="#F49A7D" />
          <stop offset="1" stopColor="#E57C5C" />
        </linearGradient>
        <linearGradient id={id("left")} x1="4" y1="16" x2="22" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E57C5C" />
          <stop offset="1" stopColor="#B8543C" />
        </linearGradient>
        <linearGradient id={id("right")} x1="40" y1="16" x2="22" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F08A6A" />
          <stop offset="1" stopColor="#C9634A" />
        </linearGradient>
        <radialGradient id={id("glow")}>
          <stop stopColor="#F08A6A" stopOpacity=".4" />
          <stop offset="1" stopColor="#F08A6A" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="22" cy="25" rx="21" ry="18" fill={`url(#${id("glow")})`} />
      <path d="M22 4.5 40 13.4 22 22.3 4 13.4Z" fill={`url(#${id("top")})`} />
      <path d="M4 13.4 22 22.3v17.2L4 30.6Z" fill={`url(#${id("left")})`} />
      <path d="M40 13.4 22 22.3v17.2l18-8.9Z" fill={`url(#${id("right")})`} />

      {/* Cap seam and silk tassels, matching the reference mark */}
      <path d="M22 13.1 33.9 7.9" stroke="#A94B35" strokeOpacity=".8" strokeWidth="1.15" strokeLinecap="round" />
      <path d="M6.9 15.7v6.9" stroke="#B8543C" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="6.9" cy="24.4" r="1.35" fill="#C9634A" />
      <path d="M37.1 17.1v6.2" stroke="#A94B35" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="37.1" cy="25.1" r="1.25" fill="#B8543C" />

      {/* Top highlight + side rim */}
      <path d="M22 4.5 40 13.4" stroke="#FFD8C8" strokeOpacity=".6" strokeWidth=".9" />
      <path d="M22 22.3v17.2" stroke="#8E3B28" strokeOpacity=".35" strokeWidth=".9" />
      <path d="M8 17.5v11.2" stroke="#FFB69E" strokeOpacity=".32" strokeWidth="1.1" />
    </svg>
  );
}
