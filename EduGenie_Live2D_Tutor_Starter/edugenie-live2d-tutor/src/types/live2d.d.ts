import type * as PIXIType from "pixi.js";

declare global {
  interface Window {
    PIXI: typeof PIXIType;
  }
}
export {};
