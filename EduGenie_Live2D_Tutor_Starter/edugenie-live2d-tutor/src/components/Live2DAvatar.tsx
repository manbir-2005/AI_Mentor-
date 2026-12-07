import { useEffect, useRef, useState } from "react";
import * as PIXI from "pixi.js";
import { Live2DModel } from "pixi-live2d-display";

export type TutorState = "idle" | "listening" | "thinking" | "speaking" | "explaining" | "happy";

type Props = {
  modelUrl: string;
  state: TutorState;
  onReady?: () => void;
  onError?: (message: string) => void;
};

const MOTION_GROUPS: Partial<Record<TutorState, string>> = {
  idle: "Idle",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  explaining: "Teaching",
  happy: "Happy"
};

export default function Live2DAvatar({ modelUrl, state, onReady, onError }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const modelRef = useRef<any>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | undefined;

    async function init() {
      if (!hostRef.current) return;
      try {
        // Required by pixi-live2d-display for its shared ticker integration.
        window.PIXI = PIXI;

        const app = new PIXI.Application({
          width: hostRef.current.clientWidth || 600,
          height: hostRef.current.clientHeight || 560,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2)
        });
        appRef.current = app;
        hostRef.current.appendChild(app.view as HTMLCanvasElement);

        const model = await Live2DModel.from(modelUrl, {
          autoInteract: false,
          autoUpdate: true
        });

        if (cancelled) {
          model.destroy();
          app.destroy(true, { children: true, texture: false, baseTexture: false });
          return;
        }

        model.anchor.set(0.5, 1);
        app.stage.addChild(model);
        modelRef.current = model;

        const fit = () => {
          if (!hostRef.current || !modelRef.current || !appRef.current) return;
          const w = hostRef.current.clientWidth;
          const h = hostRef.current.clientHeight;
          appRef.current.renderer.resize(w, h);

          // Model should be authored as a full-body portrait.
          const scale = Math.min(w / model.width, h / model.height) * 0.92;
          model.scale.set(scale);
          model.x = w / 2;
          model.y = h - 8;
        };

        fit();
        resizeObserver = new ResizeObserver(fit);
        resizeObserver.observe(hostRef.current);
        setLoaded(true);
        onReady?.();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to load Live2D model.";
        onError?.(message);
      }
    }

    void init();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (modelRef.current) {
        modelRef.current.destroy();
        modelRef.current = null;
      }
      if (appRef.current) {
        appRef.current.destroy(true, { children: true, texture: false, baseTexture: false });
        appRef.current = null;
      }
      setLoaded(false);
    };
  }, [modelUrl, onReady, onError]);

  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;

    // Motion group names must match the groups exported in your .model3.json.
    const group = MOTION_GROUPS[state];
    if (group) {
      try {
        model.motion(group);
      } catch {
        // Missing motion groups are normal while the model is being authored.
      }
    }

    // Expressions are optional and must exist in the exported model.
    if (state === "happy") {
      try { model.expression("smile"); } catch { /* optional expression */ }
    }
  }, [state, loaded]);

  return (
    <div className="avatar-stage">
      <div className="avatar-glow" />
      <div className="avatar-canvas" ref={hostRef} />
      {!loaded && <div className="avatar-loading">Loading educator model…</div>}
      <div className="avatar-floor" />
    </div>
  );
}
