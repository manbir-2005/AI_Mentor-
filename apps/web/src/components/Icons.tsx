import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

export const ArrowRight = (props: IconProps) => <Icon {...props}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Icon>;
export const ArrowUpRight = (props: IconProps) => <Icon {...props}><path d="M7 17 17 7" /><path d="M8 7h9v9" /></Icon>;
export const Check = (props: IconProps) => <Icon {...props}><path d="m5 12 4 4L19 6" /></Icon>;
export const Spark = (props: IconProps) => <Icon {...props}><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><path d="m5.6 5.6 2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" /></Icon>;
export const Target = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /></Icon>;
export const Route = (props: IconProps) => <Icon {...props}><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h5a4 4 0 0 0 0-8h-2a4 4 0 0 1 0-8" /></Icon>;
export const Book = (props: IconProps) => <Icon {...props}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5V21" /></Icon>;
export const Shield = (props: IconProps) => <Icon {...props}><path d="M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6z" /><path d="m9 12 2 2 4-4" /></Icon>;
export const Lock = (props: IconProps) => <Icon {...props}><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Icon>;
export const Mail = (props: IconProps) => <Icon {...props}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></Icon>;
export const Chevron = (props: IconProps) => <Icon {...props}><path d="m9 18 6-6-6-6" /></Icon>;
export const ChevronDown = (props: IconProps) => <Icon {...props}><path d="m6 9 6 6 6-6" /></Icon>;
export const Menu = (props: IconProps) => <Icon {...props}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
export const Close = (props: IconProps) => <Icon {...props}><path d="M6 6l12 12M18 6 6 18" /></Icon>;
export const Compass = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="9" /><path d="m15 9-2 4-4 2 2-4z" /></Icon>;
export const Layers = (props: IconProps) => <Icon {...props}><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></Icon>;
export const Home = (props: IconProps) => <Icon {...props}><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M9 20v-6h6v6" /></Icon>;
export const Chart = (props: IconProps) => <Icon {...props}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Icon>;
export const Help = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.7-1.5 1.2-1.5 2.5" /><path d="M12 17h.01" /></Icon>;
export const Crown = (props: IconProps) => <Icon {...props}><path d="m3 7 5 4 4-7 4 7 5-4-2 12H5z" /><path d="M5 19h14" /></Icon>;
export const Bell = (props: IconProps) => <Icon {...props}><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 19h4" /></Icon>;
export const Sun = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icon>;
export const Moon = (props: IconProps) => <Icon {...props}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5" /></Icon>;
export const Search = (props: IconProps) => <Icon {...props}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></Icon>;
export const Play = (props: IconProps) => <Icon {...props}><path d="m8 5 11 7-11 7z" /></Icon>;
export const PlayCircle = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4z" /></Icon>;
export const Settings = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></Icon>;
export const LogOut = (props: IconProps) => <Icon {...props}><path d="M10 5H5v14h5" /><path d="M14 8l4 4-4 4M18 12H9" /></Icon>;
export const Flame = (props: IconProps) => <Icon {...props}><path d="M12 22c4 0 7-2.8 7-6.8 0-2.9-1.7-5.2-3.4-7.2-.6-.7-1.4-1.7-2.1-3-2.2 2.5-3.1 4.8-3.1 7 0 1.4.4 2.5 1 3.4-1.4-.2-2.6-1-3.4-2.2C7 14.3 6 16 6 18c0 2.4 2.3 4 6 4Z" /></Icon>;
export const Trophy = (props: IconProps) => <Icon {...props}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3" /><path d="M12 13v4M9 21h6M10 17h4" /></Icon>;
export const Mic = (props: IconProps) => <Icon {...props}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></Icon>;
export const MicOff = (props: IconProps) => <Icon {...props}><path d="M9 5a3 3 0 0 1 6 0v6M9 9v2a3 3 0 0 0 4.2 2.8" /><path d="M5 11a7 7 0 0 0 11.2 5.7M19 11v1M12 18v3M8 21h8M3 3l18 18" /></Icon>;
export const Camera = (props: IconProps) => <Icon {...props}><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></Icon>;
export const CameraOff = (props: IconProps) => <Icon {...props}><path d="M3 6h10a2 2 0 0 1 2 2v1l5-3v10l-5-3v1M3 18h12M3 3l18 18" /></Icon>;
export const Screen = (props: IconProps) => <Icon {...props}><rect x="3" y="4" width="18" height="13" rx="1" /><path d="M8 21h8M12 17v4" /></Icon>;
export const Expand = (props: IconProps) => <Icon {...props}><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /></Icon>;
export const Send = (props: IconProps) => <Icon {...props}><path d="m3 3 18 9-18 9 4-9z" /><path d="M7 12h14" /></Icon>;
export const Note = (props: IconProps) => <Icon {...props}><path d="M5 3h14v18H5z" /><path d="M8 7h8M8 11h8M8 15h5" /></Icon>;
export const Bookmark = (props: IconProps) => <Icon {...props}><path d="M6 3h12v18l-6-4-6 4z" /></Icon>;
export const Clock = (props: IconProps) => <Icon {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>;
export const Users = (props: IconProps) => <Icon {...props}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 6" /></Icon>;
export const FileText = (props: IconProps) => <Icon {...props}><path d="M6 2h8l5 5v15H6z" /><path d="M14 2v6h5M9 12h7M9 16h7" /></Icon>;
export const Volume = (props: IconProps) => <Icon {...props}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 8a5 5 0 0 1 0 8M19.5 5.5a9 9 0 0 1 0 13" /></Icon>;
export const VolumeOff = (props: IconProps) => <Icon {...props}><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="m17 9 5 6M22 9l-5 6" /></Icon>;
export const Stop = (props: IconProps) => <Icon {...props}><rect x="5" y="5" width="14" height="14" rx="1" /></Icon>;
export const Brain = (props: IconProps) => <Icon {...props}><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5.2A3.5 3.5 0 0 0 6 18a3 3 0 0 0 5 1V5a2 2 0 0 0-2-1Z" /><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5.2A3.5 3.5 0 0 1 18 18a3 3 0 0 1-5 1V5a2 2 0 0 1 2-1Z" /></Icon>;

export const Star = (props: IconProps) => <Icon {...props}><path d="m12 3 2.7 5.7 6.3.9-4.6 4.5 1.1 6.2-5.5-2.9-5.5 2.9 1.1-6.2L3 9.6l6.3-.9z" /></Icon>;
export const PhoneOff = (props: IconProps) => <Icon {...props}><path d="M10.7 13.3a11 11 0 0 0 3 1.7l1.4-1.5a1 1 0 0 1 1.1-.2c1.2.5 2.4.8 3.7 1a1 1 0 0 1 .8 1V19a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.7a1 1 0 0 1 1 .8c.2 1.3.5 2.5 1 3.7a1 1 0 0 1-.2 1.1l-1.5 1.4" /><path d="m3 3 18 18" /></Icon>;
export const Download = (props: IconProps) => <Icon {...props}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 21h16" /></Icon>;
export const Calendar = (props: IconProps) => <Icon {...props}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></Icon>;
export const ArrowUp = (props: IconProps) => <Icon {...props}><path d="M12 19V5" /><path d="m6 11 6-6 6 6" /></Icon>;
export const GraduationCap = (props: IconProps) => <Icon {...props}><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v5c0 1.7 3 3 6 3s6-1.3 6-3v-5" /><path d="M22 9v6" /></Icon>;
export const Grid = (props: IconProps) => <Icon {...props}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Icon>;
export const Google = ({ size = 20, ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...props}>
    <path fill="#4285F4" d="M21.6 12.23c0-.7-.06-1.36-.18-2H12v3.78h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.33 2.98-7.3z" />
    <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.44l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.58A10 10 0 0 0 12 22z" />
    <path fill="#FBBC05" d="M6.41 13.89a6 6 0 0 1 0-3.78V7.53H3.06a10 10 0 0 0 0 8.94z" />
    <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.53l3.35 2.58C7.2 7.74 9.4 5.98 12 5.98z" />
  </svg>
);
