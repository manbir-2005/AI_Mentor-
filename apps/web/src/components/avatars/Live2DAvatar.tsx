import { useEffect, useRef, useState } from "react";

export type Live2DTutorState = "idle" | "listening" | "thinking" | "speaking" | "explaining" | "happy";

type Props = {
  modelUrl: string;
  state: Live2DTutorState;
  onReady?: () => void;
  onError?: (message: string) => void;
};

const MOTION_GROUPS: Partial<Record<Live2DTutorState, string>> = {
  idle: "Idle",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  explaining: "Teaching",
  happy: "Happy",
};

export function Live2DAvatar({ modelUrl, state, onReady, onError }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<any>(null);
  const modelRef = useRef<any>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | undefined;

    async function ensureCubismCore() {
      if ((window as any).Live2DCubismCore) return;
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector('script[data-cubism-core="true"]') as HTMLScriptElement | null;
        if (existing) {
          existing.addEventListener("load", () => resolve(), { once: true });
          existing.addEventListener("error", () => reject(new Error("Cubism Core failed to load")), { once: true });
          return;
        }
        const script = document.createElement("script");
        script.src = "/lib/live2dcubismcore.min.js";
        script.async = true;
        script.dataset.cubismCore = "true";
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Cubism Core not found at /lib/live2dcubismcore.min.js"));
        document.head.appendChild(script);
      });
    }

    async function init() {
      if (!hostRef.current) return;
      const fail = (message: string) => {
        if (cancelled) return;
        resizeObserver?.disconnect();
        if (modelRef.current) { modelRef.current.destroy(); modelRef.current = null; }
        if (appRef.current) { appRef.current.destroy(true, { children: true, texture: false, baseTexture: false }); appRef.current = null; }
        setLoaded(false);
        onError?.(message);
      };
      const timer = setTimeout(() => fail("Live2D tutor model timed out"), 12000);
      try {
        await ensureCubismCore();
        clearTimeout(timer);
        // Dynamic imports keep the main app compiling even when optional Live2D deps are not installed.
        const PIXI = await import(/* @vite-ignore */ "pixi.js");
        const live2d = await import(/* @vite-ignore */ "pixi-live2d-display");
        const Live2DModel = (live2d as any).Live2DModel;
        (window as any).PIXI = PIXI;

        const app = new (PIXI as any).Application({
          width: hostRef.current.clientWidth || 420,
          height: hostRef.current.clientHeight || 420,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
        });
        appRef.current = app;
        hostRef.current.appendChild(app.view as HTMLCanvasElement);

        const model = await Live2DModel.from(modelUrl, { autoInteract: false, autoUpdate: true });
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
          const scale = Math.min(w / model.width, h / model.height) * 0.92;
          model.scale.set(scale);
          model.x = w / 2;
          model.y = h - 8;
        };

        fit();
        clearTimeout(timer);
        resizeObserver = new ResizeObserver(fit);
        resizeObserver.observe(hostRef.current);
        setLoaded(true);
        onReady?.();
      } catch (error) {
        clearTimeout(timer);
        const message = error instanceof Error ? error.message : "Unable to load Live2D model.";
        onError?.(message);
      }
    }

    void init();
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (modelRef.current) { modelRef.current.destroy(); modelRef.current = null; }
      if (appRef.current) { appRef.current.destroy(true, { children: true, texture: false, baseTexture: false }); appRef.current = null; }
      setLoaded(false);
    };
  }, [modelUrl, onReady, onError]);

  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    const group = MOTION_GROUPS[state];
    if (group) { try { model.motion(group); } catch { /* motion group may be absent */ } }
    if (state === "happy") { try { model.expression("smile"); } catch { /* optional */ } }
  }, [state, loaded]);

  return (
    <div className="live2d-stage">
      <div className="live2d-canvas" ref={hostRef} />
      {!loaded && <div className="avatar-loading">Loading live tutor model…</div>}
    </div>
  );
}
