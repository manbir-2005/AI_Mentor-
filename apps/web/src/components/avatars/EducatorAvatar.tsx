import { useId } from "react";

export type EducatorId = "aarav" | "meera";
export type AvatarState =
  | "idle" | "listening" | "thinking" | "speaking" | "explaining"
  | "smiling" | "confused" | "emphasizing" | "waiting";

export const educators: Record<EducatorId, { name: string; subject: string; note: string }> = {
  aarav: { name: "Modi", subject: "Data, cloud & product engineering", note: "Original AI Tutor educator persona" },
  meera: { name: "Meera Iyer", subject: "Programming, analytics & career skills", note: "Original AI Tutor educator persona" },
};

/**
 * Premium semi-realistic 2D Indian elderly educator avatar (Modi).
 * Silver/charcoal swept-back hair, white beard/moustache, black rectangular spectacles,
 * warm peach skin, midnight navy Nehru jacket over white kurta.
 */
export function EducatorAvatar({
  persona = "aarav", state = "idle", mouth = 0.08, className = "",
}: {
  persona?: EducatorId; state?: AvatarState; mouth?: number; className?: string;
}) {
  const uid = useId().replaceAll(":", "");
  const id = (n: string) => `${uid}-${n}`;
  const open = Math.max(0.04, Math.min(1, mouth));
  const mouthRx = 10.5 + (1 - open) * 4;
  const mouthRy = 1.2 + open * 6.8;
  const eyeY = state === "smiling" ? 171 : state === "confused" ? 165 : 168;
  const eyeRy = state === "smiling" ? 4.2 : 5.8;
  const browLift = state === "confused" || state === "thinking" ? -4 : state === "smiling" ? -1 : 0;
  const smileLift = state === "smiling" ? 2 : 0;

  return (
    <svg
      className={`edu-avatar edu-avatar--${persona} is-${state} ${className}`}
      viewBox="0 0 360 440"
      role="img"
      aria-label={`${educators[persona].name}, animated AI Tutor educator, ${state}`}
    >
      <defs>
        <linearGradient id={id("skin")} x1=".18" y1=".05" x2=".9" y2="1">
          <stop offset="0%" stopColor="#F8BE9B" />
          <stop offset="28%" stopColor="#F2AA86" />
          <stop offset="58%" stopColor="#E79A74" />
          <stop offset="100%" stopColor="#D88362" />
        </linearGradient>
        <linearGradient id={id("skinShade")} x1="0" y1="0" x2=".2" y2="1">
          <stop offset="0%" stopColor="#D97A5E" stopOpacity="0" />
          <stop offset="100%" stopColor="#BE654D" stopOpacity=".42" />
        </linearGradient>
        <linearGradient id={id("neck")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#DB8A67" />
          <stop offset="100%" stopColor="#C96F56" />
        </linearGradient>

        <linearGradient id={id("hair")} x1=".1" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F3F2F5" />
          <stop offset="18%" stopColor="#DCDCE1" />
          <stop offset="38%" stopColor="#AEB0B8" />
          <stop offset="58%" stopColor="#7E808A" />
          <stop offset="78%" stopColor="#4A4B56" />
          <stop offset="100%" stopColor="#2F303A" />
        </linearGradient>
        <linearGradient id={id("hairDark")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A7A9B2" />
          <stop offset="100%" stopColor="#30313C" />
        </linearGradient>

        <linearGradient id={id("beard")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#F4F3F0" />
          <stop offset="100%" stopColor="#D9D8D5" />
        </linearGradient>
        <linearGradient id={id("beardShade")} x1="0" y1="0" x2=".1" y2="1">
          <stop offset="0%" stopColor="#D0D0CE" stopOpacity="0" />
          <stop offset="100%" stopColor="#A8A9AE" stopOpacity=".5" />
        </linearGradient>

        <linearGradient id={id("jacket")} x1=".12" y1="0" x2=".95" y2="1">
          <stop offset="0%" stopColor="#2C2D40" />
          <stop offset="40%" stopColor="#1E1F2D" />
          <stop offset="100%" stopColor="#131420" />
        </linearGradient>
        <linearGradient id={id("jacketDeep")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#171727" />
          <stop offset="100%" stopColor="#10111C" />
        </linearGradient>

        <linearGradient id={id("kurta")} x1="0" y1="0" x2=".15" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E7E7E7" />
        </linearGradient>
        <linearGradient id={id("glass") } x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".2" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity=".03" />
        </linearGradient>
        <radialGradient id={id("glow")} cx="50%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#F2C9A8" stopOpacity=".22" />
          <stop offset="100%" stopColor="#F2C9A8" stopOpacity="0" />
        </radialGradient>
        <filter id={id("soft")} x="-20%" y="-20%" width="140%" height="150%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>

      <ellipse cx="180" cy="210" rx="150" ry="170" fill={`url(#${id("glow")})`} />
      <ellipse cx="180" cy="430" rx="105" ry="12" fill="#000" opacity=".26" filter={`url(#${id("soft")})`} />

      {/* BODY */}
      <g className="edu-avatar__body">
        <path d="M54 440 C58 378 90 342 136 326 L224 326 C270 342 302 378 306 440 Z" fill={`url(#${id("kurta")})`} />
        <path d="M58 440 C66 392 98 358 144 342 L180 356 L216 342 C262 358 294 392 302 440 Z" fill="#F4F4F4" opacity=".55" />
        {/* kurta collar */}
        <path d="M150 326 L180 350 L210 326 L200 320 L180 338 L160 320 Z" fill="#FBFBFB" stroke="#DCDCDC" strokeWidth="1" />
        <path d="M180 350 L180 440" stroke="#DADADA" strokeWidth="1.1" />

        {/* jacket panels */}
        <path d="M44 440 C48 386 86 352 136 336 L160 332 L160 440 Z" fill={`url(#${id("jacket")})`} />
        <path d="M316 440 C312 386 274 352 224 336 L200 332 L200 440 Z" fill={`url(#${id("jacket")})`} />
        <path d="M136 336 C148 356 154 392 156 440 L118 440 C116 402 122 366 136 336 Z" fill="#10111C" opacity=".18" />
        <path d="M224 336 C212 356 206 392 204 440 L242 440 C244 402 238 366 224 336 Z" fill="#10111C" opacity=".18" />

        {/* mandarin collar */}
        <path d="M146 332 C156 318 168 312 180 312 C192 312 204 318 214 332 L206 340 C196 330 188 326 180 326 C172 326 164 330 154 340 Z" fill={`url(#${id("jacketDeep")})`} stroke="#3A3C52" strokeWidth=".9" />
        <path d="M154 340 L160 332 L180 340 L200 332 L206 340 L180 352 Z" fill="#1A1B2A" />

        {/* buttons */}
        <path d="M176 352 L184 352 L184 440 L176 440 Z" fill="#141522" opacity=".75" />
        {[366, 388, 410, 432].map((y) => (
          <g key={y}>
            <circle cx="180" cy={y} r="4.3" fill="#0F1018" stroke="#46485C" strokeWidth=".8" />
            <circle cx="180" cy={y} r="1.5" fill="#2C2D3C" />
          </g>
        ))}

        {/* pocket + handkerchief */}
        <path d="M92 392 L128 392 L128 420 L92 420 Z" fill="none" stroke="#34364A" strokeWidth="1.2" />
        <path d="M92 398 L128 398" stroke="#34364A" strokeWidth="1" />
        <path d="M116 392 L122 382 L132 384 L128 398 Z" fill="#F5F4F2" stroke="#D7D6D3" strokeWidth=".8" />

        <path d="M52 430 C60 392 92 360 136 342" fill="none" stroke="#7A7D96" strokeOpacity=".2" strokeWidth="1.2" />
        <path d="M308 430 C300 392 268 360 224 342" fill="none" stroke="#7A7D96" strokeOpacity=".16" strokeWidth="1.2" />
      </g>

      {/* NECK */}
      <g className="edu-avatar__neck">
        <path d="M162 272 L162 328 C162 338 170 346 180 346 C190 346 198 338 198 328 L198 272 Z" fill={`url(#${id("neck")})`} />
        <path d="M162 284 C168 296 192 296 198 284 L198 298 C192 308 168 308 162 298 Z" fill="#A95A43" opacity=".22" />
      </g>

      {/* EARS */}
      <g className="edu-avatar__ears">
        <path d="M118 176 C108 176 104 190 108 206 C112 220 122 224 128 218" fill={`url(#${id("skin")})`} stroke="#C97A5F" strokeWidth="1" />
        <path d="M114 188 C112 196 114 206 120 212" fill="none" stroke="#BE755B" strokeWidth="1.2" />
        <path d="M242 176 C252 176 256 190 252 206 C248 220 238 224 232 218" fill={`url(#${id("skin")})`} stroke="#C97A5F" strokeWidth="1" />
        <path d="M246 188 C248 196 246 206 240 212" fill="none" stroke="#BE755B" strokeWidth="1.2" />
      </g>

      {/* HAIR BACK */}
      <g className="edu-avatar__hair-back">
        <path d="M122 196 C112 154 126 108 156 90 C170 82 190 82 204 90 C234 108 248 154 238 196 C232 170 214 154 180 154 C146 154 128 170 122 196 Z" fill={`url(#${id("hairDark")})`} />
        <path d="M120 198 C114 176 118 150 132 132 C128 156 126 182 132 210 Z" fill="#9A9CA6" opacity=".9" />
        <path d="M240 198 C246 176 242 150 228 132 C232 156 234 182 228 210 Z" fill="#8C8E98" opacity=".9" />
      </g>

      {/* FACE */}
      <g className="edu-avatar__head">
        <path d="M128 136 C128 102 150 82 180 82 C210 82 232 102 232 136 L232 198 C232 244 212 274 180 282 C148 274 128 244 128 198 Z" fill={`url(#${id("skin")})`} />
        <path d="M128 190 C134 236 154 266 180 276 C206 266 226 236 232 190 L232 210 C226 246 206 272 180 282 C154 272 134 246 128 210 Z" fill={`url(#${id("skinShade")})`} />
        <ellipse cx="150" cy="186" rx="16" ry="10" fill="#F8BE9C" opacity=".35" />
        <ellipse cx="210" cy="186" rx="16" ry="10" fill="#F8BE9C" opacity=".35" />
        <path d="M150 118 C160 98 170 92 180 92 C190 92 200 98 210 118 C198 108 188 104 180 104 C172 104 162 108 150 118 Z" fill="#FAC6A8" opacity=".35" />
        <path d="M154 128 C165 124 175 124 186 128" fill="none" stroke="#B86B55" strokeOpacity=".2" strokeWidth="1.1" />
        <path d="M158 136 C168 133 178 133 188 136" fill="none" stroke="#B86B55" strokeOpacity=".14" strokeWidth="1" />
        <path d="M206 206 C214 210 220 218 220 228" fill="none" stroke="#B86B55" strokeOpacity=".16" strokeWidth="1" />
        <path d="M154 206 C146 210 140 218 140 228" fill="none" stroke="#B86B55" strokeOpacity=".16" strokeWidth="1" />

        {/* HAIR FRONT */}
        <g className="edu-avatar__hair-front">
          <path d="M126 150 C124 112 144 84 172 78 C190 74 210 78 226 92 C242 108 246 136 240 156 C232 136 214 120 194 116 C176 124 156 132 138 152 Z" fill={`url(#${id("hair")})`} />
          <path d="M166 84 C160 96 152 108 140 120" fill="none" stroke="#6E707A" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M176 84 C172 98 176 112 168 126" fill="none" stroke="#ECECEF" strokeOpacity=".8" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M190 82 C188 98 194 112 188 126" fill="none" stroke="#C8CAD1" strokeOpacity=".8" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M204 86 C206 100 212 112 210 128" fill="none" stroke="#8E9098" strokeOpacity=".75" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M218 96 C224 110 228 126 228 142" fill="none" stroke="#6D6F79" strokeOpacity=".7" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M152 104 C148 120 146 136 142 150" fill="none" stroke="#DDDEE3" strokeOpacity=".75" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M156 98 C168 88 184 84 198 88 C188 92 174 96 162 106 Z" fill="#F5F5F7" opacity=".6" />
        </g>

        {/* BROWS */}
        <g className="edu-avatar__brows">
          <path d={`M142 ${150 + browLift} C152 ${142 + browLift} 166 ${140 + browLift} 176 ${146 + browLift}`} fill="none" stroke="#4A4A54" strokeWidth="3.5" strokeLinecap="round" />
          <path d={`M146 ${153 + browLift} C154 ${147 + browLift} 164 ${146 + browLift} 172 ${149 + browLift}`} fill="none" stroke="#8A8C96" strokeWidth="1" strokeLinecap="round" />
          <path d={`M184 ${146 + browLift} C194 ${140 + browLift} 208 ${142 + browLift} 218 ${150 + browLift}`} fill="none" stroke="#4A4A54" strokeWidth="3.5" strokeLinecap="round" />
          <path d={`M188 ${149 + browLift} C196 ${146 + browLift} 206 ${147 + browLift} 214 ${153 + browLift}`} fill="none" stroke="#8A8C96" strokeWidth="1" strokeLinecap="round" />
        </g>

        {/* EYES */}
        <g className="edu-avatar__eyes">
          <g className="edu-avatar__eye edu-avatar__eye--left">
            <path d={`M148 ${eyeY} C153 ${eyeY - eyeRy} 167 ${eyeY - eyeRy} 172 ${eyeY} C167 ${eyeY + eyeRy} 153 ${eyeY + eyeRy} 148 ${eyeY} Z`} fill="#F7F6F3" />
            <circle cx="160" cy={eyeY + 0.4} r="4.8" fill="#4A3F38" />
            <circle cx="160" cy={eyeY + 0.4} r="2.6" fill="#1E1A18" />
            <circle cx="162.2" cy={eyeY - 1.2} r="1.3" fill="#FFFFFF" />
            <path d={`M147 ${eyeY - 1} C152 ${eyeY - 7} 166 ${eyeY - 7} 171 ${eyeY - 1}`} fill="none" stroke="#7A5A4A" strokeWidth="1.4" />
            <path d={`M148 ${eyeY + 3.8} C154 ${eyeY + 7.5} 164 ${eyeY + 7.5} 170 ${eyeY + 3.8}`} fill="none" stroke="#D3A893" strokeWidth="1" />
          </g>
          <g className="edu-avatar__eye edu-avatar__eye--right">
            <path d={`M188 ${eyeY} C193 ${eyeY - eyeRy} 207 ${eyeY - eyeRy} 212 ${eyeY} C207 ${eyeY + eyeRy} 193 ${eyeY + eyeRy} 188 ${eyeY} Z`} fill="#F7F6F3" />
            <circle cx="200" cy={eyeY + 0.4} r="4.8" fill="#4A3F38" />
            <circle cx="200" cy={eyeY + 0.4} r="2.6" fill="#1E1A18" />
            <circle cx="202.2" cy={eyeY - 1.2} r="1.3" fill="#FFFFFF" />
            <path d={`M189 ${eyeY - 1} C194 ${eyeY - 7} 208 ${eyeY - 7} 213 ${eyeY - 1}`} fill="none" stroke="#7A5A4A" strokeWidth="1.4" />
            <path d={`M190 ${eyeY + 3.8} C196 ${eyeY + 7.5} 206 ${eyeY + 7.5} 212 ${eyeY + 3.8}`} fill="none" stroke="#D3A893" strokeWidth="1" />
          </g>
        </g>

        {/* GLASSES */}
        <g className="edu-avatar__glasses">
          <rect x="140" y={eyeY - 13} width="36" height="26" rx="4" fill={`url(#${id("glass")})`} stroke="#171717" strokeWidth="3.2" />
          <rect x="184" y={eyeY - 13} width="36" height="26" rx="4" fill={`url(#${id("glass")})`} stroke="#171717" strokeWidth="3.2" />
          <path d={`M176 ${eyeY - 1} L184 ${eyeY - 1}`} stroke="#171717" strokeWidth="2.8" strokeLinecap="round" />
          <path d={`M140 ${eyeY + 1} L128 ${eyeY + 5}`} stroke="#171717" strokeWidth="2.4" strokeLinecap="round" />
          <path d={`M220 ${eyeY + 1} L232 ${eyeY + 5}`} stroke="#171717" strokeWidth="2.4" strokeLinecap="round" />
          <path d={`M145 ${eyeY - 5} L156 ${eyeY - 9}`} stroke="#FFFFFF" strokeOpacity=".35" strokeWidth="1.2" />
          <path d={`M189 ${eyeY - 5} L200 ${eyeY - 9}`} stroke="#FFFFFF" strokeOpacity=".35" strokeWidth="1.2" />
        </g>

        {/* NOSE */}
        <g className="edu-avatar__nose">
          <path d="M180 164 C177 176 174 188 175 198 C177 204 183 204 185 198" fill="none" stroke="#B86F59" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M170 202 C174 206 186 206 190 202" fill="none" stroke="#A85F4A" strokeOpacity=".45" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M176 191 C176 195 178 197 180 198" fill="none" stroke="#D89A84" strokeWidth="1" strokeLinecap="round" />
        </g>

        {/* MOUSTACHE */}
        <g className="edu-avatar__moustache">
          <path d="M150 214 C158 206 170 204 180 208 C190 204 202 206 210 214 C204 218 194 222 180 220 C166 222 156 218 150 214 Z" fill={`url(#${id("beard")})`} stroke="#D2D1CE" strokeWidth=".8" />
          <path d="M160 214 C168 210 174 210 180 212 C186 210 192 210 200 214" fill="none" stroke="#CFCFCD" strokeWidth="1" />
          <path d="M166 216 C172 214 176 214 180 215 C184 214 188 214 194 216" fill="none" stroke="#DADAD8" strokeWidth=".8" />
        </g>

        {/* MOUTH */}
        <g className="edu-avatar__mouth" transform={`translate(180 ${225 - smileLift})`}>
          <path d={`M-${mouthRx + 2} ${-1} Q0 ${-4 - smileLift} ${mouthRx - 2} ${-1}`} fill="none" stroke="#A85A49" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="0" cy="2" rx={mouthRx} ry={mouthRy} fill="#5A2E2A" />
          {open > 0.2 && <ellipse cx="0" cy={2 - mouthRy * 0.35} rx={mouthRx * 0.82} ry={Math.max(1, mouthRy * 0.28)} fill="#F3EFEC" opacity=".92" />}
          {open > 0.35 && <ellipse cx="0" cy={2 + mouthRy * 0.35} rx={mouthRx * 0.55} ry={Math.max(1, mouthRy * 0.32)} fill="#C96F66" opacity=".7" />}
          <path d={`M-${mouthRx} 2 Q0 ${6 + mouthRy * 0.45} ${mouthRx} 2`} fill="none" stroke="#8F4B3E" strokeWidth="1.2" strokeLinecap="round" />
        </g>

        {/* BEARD */}
        <g className="edu-avatar__beard">
          <path d="M132 206 C132 236 146 266 180 282 C214 266 228 236 228 206 C224 228 214 246 198 258 C194 248 188 242 180 242 C172 242 166 248 162 258 C146 246 136 228 132 206 Z" fill={`url(#${id("beard")})`} />
          <path d="M142 236 C148 256 160 270 180 278 C200 270 212 256 218 236 C210 250 198 262 180 270 C162 262 150 250 142 236 Z" fill={`url(#${id("beardShade")})`} />
          <path d="M128 188 C126 210 130 232 140 248 C138 228 136 210 136 192 Z" fill="#DEDEDC" opacity=".75" />
          <path d="M232 188 C234 210 230 232 220 248 C222 228 224 210 224 192 Z" fill="#D8D8D8" opacity=".75" />
          <path d="M160 250 C166 262 172 268 180 272 C188 268 194 262 200 250" fill="none" stroke="#D2D2D0" strokeWidth="1" />
          <path d="M168 246 C172 256 176 262 180 266 C184 262 188 256 192 246" fill="none" stroke="#CCCBCA" strokeWidth=".9" />
          <path d="M150 236 C154 250 160 260 170 268" fill="none" stroke="#DEDEDC" strokeWidth=".9" />
          <path d="M210 236 C206 250 200 260 190 268" fill="none" stroke="#DEDEDC" strokeWidth=".9" />
          <path d="M172 272 C176 276 184 276 188 272" fill="none" stroke="#FFFFFF" strokeOpacity=".65" strokeWidth="1.3" strokeLinecap="round" />
        </g>

        <path d="M132 182 C136 228 152 258 180 272 C208 258 224 228 228 182" fill="none" stroke="#B96E59" strokeOpacity=".18" strokeWidth="1.4" />
      </g>
    </svg>
  );
}
