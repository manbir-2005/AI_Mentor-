import { useState } from "react";
import { EducatorAvatar, type AvatarState, type EducatorId } from "./EducatorAvatar";
import { Live2DAvatar } from "./Live2DAvatar";

const DEFAULT_LIVE2D_MODEL = "/avatars/modi-inspired/modi.model3.json";

export function SmartAvatar({
  persona,
  state,
  mouth,
  modelUrl = DEFAULT_LIVE2D_MODEL,
}: {
  persona: EducatorId;
  state: AvatarState;
  mouth: number;
  modelUrl?: string;
}) {
  const [live2dFailed, setLive2dFailed] = useState(false);
  const [tryLive2d, setTryLive2d] = useState(true);
  const live2dState = state === "waiting" ? "idle" : state === "confused" ? "thinking" : state === "smiling" ? "happy" : state;

  if (!tryLive2d || live2dFailed) {
    return (
      <div className="smart-avatar-wrap">
        <EducatorAvatar persona={persona} state={state} mouth={mouth} />
      </div>
    );
  }

  return (
    <Live2DAvatar
      modelUrl={modelUrl}
      state={live2dState as "idle" | "listening" | "thinking" | "speaking" | "explaining" | "happy"}
      onError={() => setLive2dFailed(true)}
    />
  );
}
