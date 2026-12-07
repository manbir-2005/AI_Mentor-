import type { SVGProps } from "react";

type NavIconProps = SVGProps<SVGSVGElement> & { size?: number };

function NavIcon({ size = 20, children, ...props }: NavIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

/**
 * Solid navigation glyphs matching the reference sidebar. Cut-outs are drawn with
 * evenodd so the icons stay readable on both charcoal and ivory surfaces.
 */
export const NavHome = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="M11.32 2.36a1.1 1.1 0 0 1 1.36 0l8.45 7.05c.24.2.38.5.38.81V19.4a2.2 2.2 0 0 1-2.2 2.2h-3.9v-6.05a1.2 1.2 0 0 0-1.2-1.2h-4.4a1.2 1.2 0 0 0-1.2 1.2v6.05H4.69a2.2 2.2 0 0 1-2.2-2.2V10.2c0-.31.14-.6.38-.81ZM10.1 21.6h3.8v-5.4h-3.8Z"
    />
  </NavIcon>
);

export const NavCourses = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="M6.1 2.1h11.8A2.6 2.6 0 0 1 20.5 4.7v14.6a2.6 2.6 0 0 1-2.6 2.6H6.1a2.6 2.6 0 0 1-2.6-2.6V4.7a2.6 2.6 0 0 1 2.6-2.6Zm1.15 4.4a1 1 0 0 0 0 2h9.5a1 1 0 1 0 0-2Zm0 4.2a1 1 0 1 0 0 2h6.3a1 1 0 1 0 0-2Zm0 4.2a1 1 0 1 0 0 2h8.2a1 1 0 1 0 0-2Z"
    />
    <path d="M6.2 18.2a1.8 1.8 0 0 0 0 3.6h1.1v-3.6Z" opacity=".55" />
  </NavIcon>
);

export const NavTutor = (props: NavIconProps) => (
  <NavIcon {...props}>
    <circle cx="10.2" cy="8.1" r="3.7" />
    <path d="M3.1 19.5a7.1 7.1 0 0 1 14.2 0c0 .55-.45 1-1 1H4.1c-.55 0-1-.45-1-1Z" />
    <path d="m18.4 3.2.68 1.87 1.87.68-1.87.68-.68 1.87-.68-1.87-1.87-.68 1.87-.68Z" />
    <circle cx="21.2" cy="9.4" r=".85" />
  </NavIcon>
);

export const NavPractice = (props: NavIconProps) => (
  <NavIcon {...props}>
    <circle cx="12" cy="6.7" r="2.85" />
    <path d="M7 16.2a5 5 0 0 1 10 0v2.8c0 .77-.63 1.4-1.4 1.4H8.4c-.77 0-1.4-.63-1.4-1.4Z" />
    <circle cx="4.7" cy="9.1" r="2.15" />
    <path d="M.9 17.2a3.9 3.9 0 0 1 6.42-2.86 6.6 6.6 0 0 0-1.85 3.4H1.95a1.05 1.05 0 0 1-1.05-1.05Z" />
    <circle cx="19.3" cy="9.1" r="2.15" />
    <path d="M23.1 17.2a3.9 3.9 0 0 0-6.42-2.86 6.6 6.6 0 0 1 1.85 3.4h3.52c.58 0 1.05-.47 1.05-1.05Z" />
  </NavIcon>
);

export const NavPerformance = (props: NavIconProps) => (
  <NavIcon {...props}>
    <rect x="2.4" y="13.4" width="4.2" height="8.1" rx="1.2" />
    <rect x="9.9" y="9.1" width="4.2" height="12.4" rx="1.2" />
    <rect x="17.4" y="4.4" width="4.2" height="17.1" rx="1.2" />
    <path d="M3.3 7.6 8.4 4l3.2 2.4L17.3 1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14 1.2h4.2v4.2Z" />
  </NavIcon>
);

export const NavCareer = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="M12 2.2 20.2 6v5.6c0 4.8-3.3 8.9-8.2 10.2-4.9-1.3-8.2-5.4-8.2-10.2V6Zm.1 4.2a4.9 4.9 0 0 0-3.4 8.45c.32.3.63.55.94.76v1.62a.7.7 0 0 0 1.05.6l1.41-.8 1.41.8a.7.7 0 0 0 1.05-.6v-1.62c.31-.21.62-.46.94-.76A4.9 4.9 0 0 0 12.1 6.4Z"
    />
  </NavIcon>
);

export const NavResources = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="m12 1.8 8.1 3.4v6.3c0 5.1-3.4 9.4-8.1 10.7-4.7-1.3-8.1-5.6-8.1-10.7V5.2Zm0 4.1a3 3 0 0 0-2.95 3.6c.17.9.7 1.66 1.41 2.14v1.52c0 .33.27.6.6.6h1.88a.6.6 0 0 0 .6-.6v-1.52a3 3 0 0 0 1.41-2.14A3 3 0 0 0 12 5.9Z"
    />
    <path d="M8.6 19.4c1 .8 2.1 1.4 3.4 1.8 1.3-.4 2.4-1 3.4-1.8l-3.4 1.3Z" opacity=".6" />
  </NavIcon>
);

export const NavSettings = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="m10.15 1.9 3.7.02.48 2.34 1.35.56 2.08-1.16 2.62 2.6-1.16 2.1.56 1.36 2.32.47v3.7l-2.31.48-.57 1.36 1.15 2.08-2.6 2.6-2.09-1.15-1.35.56-.47 2.33h-3.7l-.48-2.32-1.36-.57-2.08 1.16-2.6-2.6 1.15-2.09-.56-1.35-2.33-.48v-3.7l2.32-.47.57-1.36-1.16-2.08 2.6-2.6 2.09 1.15 1.35-.56ZM12 8.35a3.65 3.65 0 1 0 0 7.3 3.65 3.65 0 0 0 0-7.3Z"
    />
  </NavIcon>
);

export const NavHelp = (props: NavIconProps) => (
  <NavIcon {...props}>
    <path
      fillRule="evenodd"
      d="M12 2.1a9.9 9.9 0 1 0 0 19.8 9.9 9.9 0 0 0 0-19.8Zm0 1.9a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm.07 3.25c-1.87 0-3.32 1.28-3.32 3.02 0 .52.4.9.94.9.52 0 .86-.34.94-.84.14-.77.63-1.15 1.43-1.15.82 0 1.38.46 1.38 1.13 0 .53-.25.86-.95 1.38-1 .74-1.31 1.3-1.31 2.24v.2c0 .5.35.84.86.84.5 0 .85-.34.85-.82 0-.65.23-.98 1.03-1.58.98-.74 1.4-1.4 1.4-2.38 0-1.83-1.5-3.06-3.25-3.06Zm-.06 9.86a1.18 1.18 0 1 0 0 2.36 1.18 1.18 0 0 0 0-2.36Z"
    />
  </NavIcon>
);
