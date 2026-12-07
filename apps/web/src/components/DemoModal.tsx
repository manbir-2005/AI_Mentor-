import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Close, Play, Stop } from "./Icons";
import { SmartAvatar } from "./avatars/SmartAvatar";

/** Small, honest product demo: plays the reference voice clip beside the tutor. */
export function DemoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      audio.current?.pause();
      setPlaying(false);
    };
  }, [open, onClose]);

  if (!open) return null;

  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (element.paused) {
      void element.play().catch(() => setPlaying(false));
    } else {
      element.pause();
    }
  };

  return createPortal(
    <div className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="demo-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="demo-modal__panel">
        <button className="demo-modal__close" type="button" onClick={onClose} aria-label="Close demo"><Close size={18} /></button>

        <div className="demo-modal__stage">
          <div className="demo-modal__halo" aria-hidden="true" />
          <SmartAvatar persona="aarav" state={playing ? "speaking" : "smiling"} mouth={playing ? 0.55 : 0.08} />
          <div className={`demo-modal__wave${playing ? " is-playing" : ""}`} aria-hidden="true">
            {Array.from({ length: 22 }).map((_, index) => <i key={index} />)}
          </div>
        </div>

        <div className="demo-modal__copy">
          <p className="demo-modal__eyebrow">LIVE VOICE DEMO</p>
          <h2 id="demo-title">Meet your <span>AI educator</span></h2>
          <p>
            Modi is an original AI Tutor mentor persona. This clip is the reference voice
            direction; live replies use your browser voice until a licensed voice provider is connected.
          </p>

          <div className="demo-modal__player">
            <button type="button" onClick={toggle} aria-label={playing ? "Pause voice sample" : "Play voice sample"}>
              {playing ? <Stop size={18} /> : <Play size={18} />}
            </button>
            <div className="demo-modal__track">
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={progress}
                aria-label="Audio progress"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (audio.current) audio.current.currentTime = next;
                  setProgress(next);
                }}
              />
              <span>{format(progress)} / {duration ? format(duration) : "0:00"}</span>
            </div>
          </div>

          <audio
            ref={audio}
            src="/audio/tutor-sample.mp3"
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => { setPlaying(false); setProgress(0); }}
            onTimeUpdate={(event) => setProgress(event.currentTarget.currentTime)}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          />

          <div className="demo-modal__actions">
            <Link className="button" to="/classroom" onClick={onClose}>OPEN LIVE TUTOR</Link>
            <button className="button button--outline" type="button" onClick={onClose}>CLOSE DEMO</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function format(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
