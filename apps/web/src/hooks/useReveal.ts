import { useEffect } from "react";

/** Reveals [data-reveal] elements as they scroll into view. Re-runs when async data lands. */
export function useReveal(...deps: unknown[]): void {
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-visible)");
    if (!("IntersectionObserver" in window)) {
      targets.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const element = entry.target as HTMLElement;
          const siblings = Array.from(element.parentElement?.children ?? []);
          const delay = Math.max(0, siblings.indexOf(element)) * 70;
          window.setTimeout(() => element.classList.add("is-visible"), delay);
          observer.unobserve(element);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    targets.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
