import { useId } from "react";

/**
 * Original native-SVG hero asset: three hardcover books, a floating
 * graduation cap and a glowing AI processor. Every surface is drawn from the
 * AI Tutor palette so it survives both themes without a bitmap fallback.
 */
export function HeroIllustration({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const raw = useId();
  const uid = raw.replaceAll(":", "");
  const id = (name: string) => `${uid}-${name}`;

  return (
    <svg
      className={`hero-art${compact ? " hero-art--compact" : ""} ${className}`}
      viewBox="0 0 560 420"
      role="img"
      aria-label="Three stacked hardcover books beneath a floating graduation cap, beside a glowing AI processor"
    >
      <defs>
        <linearGradient id={id("cover")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#55545A" />
          <stop offset=".48" stopColor="#3A393F" />
          <stop offset="1" stopColor="#202025" />
        </linearGradient>
        <linearGradient id={id("cover2")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F4F51" />
          <stop offset="1" stopColor="#242327" />
        </linearGradient>
        <linearGradient id={id("pages")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F7F6F3" />
          <stop offset=".55" stopColor="#E4E1DA" />
          <stop offset="1" stopColor="#BCB9B2" />
        </linearGradient>
        <linearGradient id={id("coral")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F5A48A" />
          <stop offset=".5" stopColor="#F08A6A" />
          <stop offset="1" stopColor="#D06D52" />
        </linearGradient>
        <linearGradient id={id("champagne")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F0DEC4" />
          <stop offset=".55" stopColor="#D6B58A" />
          <stop offset="1" stopColor="#9E7B50" />
        </linearGradient>
        <linearGradient id={id("cap")} x1="0" y1="0" x2=".7" y2="1">
          <stop offset="0" stopColor="#4A494F" />
          <stop offset=".45" stopColor="#2C2B30" />
          <stop offset="1" stopColor="#111013" />
        </linearGradient>
        <linearGradient id={id("capSide")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#27262B" />
          <stop offset="1" stopColor="#0D0C0F" />
        </linearGradient>
        <linearGradient id={id("chip")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3E3D43" />
          <stop offset=".6" stopColor="#242329" />
          <stop offset="1" stopColor="#141317" />
        </linearGradient>
        <linearGradient id={id("chipText")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F7F6F3" />
          <stop offset=".55" stopColor="#D6B58A" />
          <stop offset="1" stopColor="#F08A6A" />
        </linearGradient>
        <radialGradient id={id("glow")}>
          <stop offset="0" stopColor="#F08A6A" stopOpacity=".55" />
          <stop offset=".55" stopColor="#F08A6A" stopOpacity=".14" />
          <stop offset="1" stopColor="#F08A6A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("champGlow")}>
          <stop offset="0" stopColor="#D6B58A" stopOpacity=".34" />
          <stop offset="1" stopColor="#D6B58A" stopOpacity="0" />
        </radialGradient>
        <filter id={id("soft")} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id={id("chipGlow")} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={id("shadow")} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#000000" floodOpacity=".45" />
        </filter>
      </defs>

      <g className="hero-art__scene">
        <ellipse cx="278" cy="366" rx="188" ry="24" fill="#000" opacity=".34" filter={`url(#${id("soft")})`} />
        <ellipse cx="300" cy="214" rx="190" ry="160" fill={`url(#${id("champGlow")})`} opacity=".7" />

        <g className="hero-art__orbit" opacity=".7">
          <ellipse cx="290" cy="222" rx="212" ry="118" fill="none" stroke="#D6B58A" strokeOpacity=".22" strokeDasharray="3 12" />
          <ellipse cx="290" cy="222" rx="168" ry="88" fill="none" stroke="#F08A6A" strokeOpacity=".14" />
        </g>

        <g className="hero-art__shard hero-art__shard--a">
          <polygon points="44,196 94,166 110,214 62,242" fill="#F08A6A" opacity=".10" />
          <polygon points="44,196 94,166 110,214 62,242" fill="none" stroke="#F08A6A" strokeOpacity=".45" />
        </g>
        <g className="hero-art__shard hero-art__shard--b">
          <polygon points="466,118 509,92 527,132 486,158" fill="#D6B58A" opacity=".08" />
          <polygon points="466,118 509,92 527,132 486,158" fill="none" stroke="#D6B58A" strokeOpacity=".4" />
        </g>
        <g className="hero-art__shard hero-art__shard--c">
          <polygon points="446,332 482,312 500,344 462,366" fill="#4F4F51" opacity=".45" />
          <polyline points="446,332 482,312 500,344 462,366" fill="none" stroke="#D6B58A" strokeOpacity=".35" />
        </g>

        <g className="hero-art__books" filter={`url(#${id("shadow")})`}>
          <g className="hero-art__book hero-art__book--base">
            <polygon points="80,304 340,270 426,299 166,334" fill={`url(#${id("cover")})`} stroke="#66646A" strokeOpacity=".55" />
            <polygon points="80,304 166,334 166,360 80,330" fill={`url(#${id("champagne")})`} />
            <polygon points="80,304 166,334 166,340 80,310" fill="#F7F6F3" opacity=".22" />
            <polygon points="166,334 426,299 426,326 166,360" fill={`url(#${id("pages")})`} />
            <path d="M172 340 420 306M174 346 420 312M176 352 420 318" stroke="#9A968D" strokeWidth="1" opacity=".55" />
            <path d="M92 313 154 336" stroke="#2C2B30" strokeOpacity=".2" />
            <path d="M340 270 426 299" stroke="#F08A6A" strokeOpacity=".55" strokeWidth="1.4" />
          </g>

          <g className="hero-art__book hero-art__book--mid">
            <polygon points="92,268 352,234 438,263 178,298" fill={`url(#${id("cover2")})`} stroke="#66646A" strokeOpacity=".5" />
            <polygon points="92,268 178,298 178,323 92,293" fill={`url(#${id("coral")})`} />
            <polygon points="92,268 178,298 178,304 92,274" fill="#F7F6F3" opacity=".28" />
            <polygon points="178,298 438,263 438,289 178,323" fill={`url(#${id("pages")})`} />
            <path d="M184 304 432 270M186 310 432 276M188 316 432 282" stroke="#9A968D" strokeWidth="1" opacity=".5" />
            <path d="M352 234 438 263" stroke="#D6B58A" strokeOpacity=".5" />
            <path d="M400 249 L438 259 L438 280 L400 270 Z" fill="#D6B58A" opacity=".18" />
          </g>

          <g className="hero-art__book hero-art__book--top">
            <polygon points="104,232 364,198 450,227 190,262" fill={`url(#${id("cover")})`} stroke="#6C6A71" strokeOpacity=".6" />
            <polygon points="104,232 190,262 190,286 104,256" fill={`url(#${id("champagne")})`} />
            <polygon points="104,232 190,262 190,268 104,238" fill="#F7F6F3" opacity=".3" />
            <polygon points="190,262 450,227 450,252 190,286" fill={`url(#${id("pages")})`} />
            <path d="M196 268 444 234M198 274 444 240M200 280 444 246" stroke="#9A968D" strokeWidth="1" opacity=".5" />
            <path d="M364 198 450 227" stroke="#F08A6A" strokeOpacity=".7" strokeWidth="1.5" />
            <path d="M212 250 250 246 256 266 218 270 Z" fill="#F08A6A" opacity=".8" />
            <path d="M214 252 252 248" stroke="#F7F6F3" strokeOpacity=".45" />
          </g>

          <g className="hero-art__bookmark">
            <path d="M384 210 L398 208 L398 248 L391 241 L384 249 Z" fill="#F08A6A" />
            <path d="M387 212 387 242" stroke="#F7F6F3" strokeOpacity=".35" />
          </g>
        </g>

        <g className="hero-art__cap" filter={`url(#${id("shadow")})`}>
          <polygon points="236,94 330,56 430,92 336,130" fill={`url(#${id("cap")})`} stroke="#79777E" strokeOpacity=".5" />
          <polygon points="236,94 336,130 336,188 236,152" fill={`url(#${id("capSide")})`} />
          <polygon points="430,92 336,130 336,188 430,150" fill={`url(#${id("cap")})`} />
          <path d="M236 94 336 130" stroke="#D6B58A" strokeOpacity=".55" strokeWidth="1.2" />
          <path d="M336 130 336 188" stroke="#D6B58A" strokeOpacity=".28" />
          <path d="M246 99 336 132 336 180 246 147 Z" fill="#4F4F51" opacity=".24" />
          <ellipse cx="333" cy="73" rx="8" ry="4" fill="#D6B58A" />
          <path d="M333 73 333 58" stroke="#D6B58A" strokeWidth="1.3" />
          <g className="hero-art__tassel">
            <path d="M428 96 C452 114 448 148 438 172" fill="none" stroke="#D6B58A" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M436 168 446 177 438 188 429 179 Z" fill="#D6B58A" />
            <path d="M433 174 441 178" stroke="#2C2B30" strokeOpacity=".5" />
          </g>
        </g>

        <g className="hero-art__chip" filter={`url(#${id("chipGlow")})`} transform="rotate(-8 462 245)">
          <ellipse cx="462" cy="245" rx="92" ry="80" fill={`url(#${id("glow")})`} />
          <g stroke="#F08A6A" strokeWidth="2" strokeLinecap="round" opacity=".85">
            <path d="M438 212 438 196M454 212 454 196M470 212 470 196M486 212 486 196" />
            <path d="M438 278 438 294M454 278 454 294M470 278 470 294M486 278 486 294" />
            <path d="M420 228 404 228M420 244 404 244M420 260 404 260M420 276 404 276" />
            <path d="M504 228 520 228M504 244 520 244M504 260 520 260M504 276 520 276" />
          </g>
          <rect x="412" y="204" width="100" height="88" rx="7" fill={`url(#${id("chip")})`} stroke="#D6B58A" strokeOpacity=".55" />
          <rect x="422" y="214" width="80" height="68" rx="4" fill="none" stroke="#F08A6A" strokeOpacity=".34" />
          <path d="M412 218 422 204M512 218 502 204M412 278 422 292M512 278 502 292" stroke="#D6B58A" strokeOpacity=".3" />
          <text x="462" y="256" textAnchor="middle" fontFamily="Plus Jakarta Sans, Inter, sans-serif" fontSize="30" fontWeight="800" letterSpacing="-1" fill={`url(#${id("chipText")})`}>AI</text>
          <circle cx="496" cy="216" r="2.6" fill="#F08A6A" className="hero-art__chipLight" />
        </g>

        <g className="hero-art__ring">
          <circle cx="446" cy="332" r="17" fill="none" stroke="#D6B58A" strokeOpacity=".65" />
          <circle cx="446" cy="332" r="5" fill="#F08A6A" />
        </g>

        <g className="hero-art__sparkles">
          <circle cx="78" cy="142" r="2.5" fill="#D6B58A" opacity=".9" />
          <circle cx="116" cy="176" r="1.6" fill="#F08A6A" opacity=".8" />
          <circle cx="482" cy="88" r="2" fill="#F08A6A" opacity=".9" />
          <circle cx="510" cy="188" r="2.8" fill="#D6B58A" opacity=".55" />
          <circle cx="152" cy="96" r="1.8" fill="#D6D6D6" opacity=".55" />
          <circle cx="404" cy="312" r="2" fill="#D6B58A" opacity=".6" />
        </g>

        <g className="hero-art__floor" opacity=".5">
          <path d="M96 376 450 342" stroke="#D6B58A" strokeOpacity=".3" />
          <path d="M132 388 414 358" stroke="#F08A6A" strokeOpacity=".2" />
        </g>
      </g>
    </svg>
  );
}
