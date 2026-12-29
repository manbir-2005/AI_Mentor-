import { useEffect, useState } from "react";
import { currentServiceState, SERVICE_EVENT, type ServiceState } from "../api/client";

const messages: Record<Exclude<ServiceState, null>, string> = {
  offline: "You're offline or the server can't be reached. We'll keep trying as you go.",
  ai: "The AI tutor is taking a break. Lessons you've opened before still work; new ones will be back shortly.",
  db: "We can't save or load your progress right now. Try again in a moment.",
};

/** One banner for every page: reads the "service" of the last failed request and clears on the next success. */
export function ServiceBanner() {
  const [down, setDown] = useState<ServiceState>(currentServiceState);
  useEffect(() => {
    const onChange = (event: Event) => setDown((event as CustomEvent<ServiceState>).detail);
    window.addEventListener(SERVICE_EVENT, onChange);
    return () => window.removeEventListener(SERVICE_EVENT, onChange);
  }, []);
  if (!down) return null;
  return (
    <div className="service-banner" role="status">
      {messages[down]}
    </div>
  );
}
