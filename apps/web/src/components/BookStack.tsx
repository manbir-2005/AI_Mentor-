import { HeroIllustration } from "./visuals/HeroIllustration";

/** Kept as the shared course-art export used by the dashboard. */
export function BookStack({ compact = false }: { compact?: boolean }) {
  return <HeroIllustration compact={compact} />;
}
