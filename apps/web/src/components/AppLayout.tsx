import { useQuery } from "@tanstack/react-query";
import { ServiceBanner } from "./ServiceBanner";
import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { apiFetch } from "../api/client";
import { useRoles, type RoleWithSkills } from "../api/queries";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../hooks/useTheme";
import { BrandMark } from "./BrandMark";
import {
  ArrowRight, Bell, Book, Chevron, Close, Crown, Lock,
  LogOut, Menu, Moon, Search, Settings, Spark, Sun,
} from "./Icons";
import { NavCareer, NavCourses, NavHelp, NavHome, NavPerformance, NavPractice, NavResources, NavSettings, NavTutor } from "./NavIcons";

interface NavItem {
  label: string;
  to?: string;
  icon: typeof NavHome;
  disabled?: boolean;
  note?: string;
}

const primary: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: NavHome },
  { label: "My Courses", to: "/courses", icon: NavCourses },
  { label: "AI Tutor", to: "/classroom", icon: NavTutor },
  { label: "Practice Arena", to: "/practice", icon: NavPractice },
  { label: "Performance", to: "/performance", icon: NavPerformance },
  { label: "Career Guide", to: "/roles", icon: NavCareer },
  { label: "Study Resources", to: "/resources", icon: NavResources },
];

const secondary: NavItem[] = [
  { label: "Settings", to: "/settings", icon: NavSettings },
  { label: "Help & Support", to: "/#how", icon: NavHelp },
];

const pages = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "My Courses", to: "/courses" },
  { label: "AI Tutor", to: "/classroom" },
  { label: "Practice Arena", to: "/practice" },
  { label: "Performance", to: "/performance" },
  { label: "Career Guide", to: "/roles" },
  { label: "Study Resources", to: "/resources" },
  { label: "Settings", to: "/settings" },
];

function NavEntry({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  if (item.disabled || !item.to) {
    return (
      <div className="nav-entry is-disabled" title={`${item.label} — ${item.note ?? "not available in Phase 1"}`}>
        <Icon size={18} /><span>{item.label}</span><Lock size={13} />
      </div>
    );
  }
  return (
    <NavLink to={item.to} onClick={onNavigate} className={({ isActive }) => `nav-entry${isActive ? " active" : ""}`}>
      <span className="nav-entry__icon"><Icon size={21} /></span>
      <span>{item.label}</span>
    </NavLink>
  );
}

export function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showBell, setShowBell] = useState(false);
  const [bellRead, setBellRead] = useState(false);
  const { data: rolesData } = useRoles();
  const { data: paths } = useQuery({
    queryKey: ["my-paths"],
    queryFn: () => apiFetch<{ paths: Array<{ pathId: string; role: string }> }>("/path"),
  });

  const name = user?.email.split("@")[0] ?? "Learner";
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);

  const pageMatches = query.trim()
    ? pages.filter((page) => page.label.toLowerCase().includes(query.toLowerCase())).slice(0, 3).map((page) => ({ type: "Page", ...page }))
    : [];
  const matches = query.trim().length > 0
    ? [
        ...pageMatches,
        ...(rolesData?.roles ?? []).flatMap((role: RoleWithSkills) => [
          ...(role.roleName.toLowerCase().includes(query.toLowerCase()) ? [{ type: "Role", label: role.roleName, to: "/roles" }] : []),
          ...role.skills
            .filter((skill) => skill.skillKey.replaceAll("_", " ").includes(query.toLowerCase()))
            .slice(0, 3)
            .map((skill) => ({ type: "Skill", label: skill.skillKey.replaceAll("_", " "), to: "/dashboard" })),
        ]),
      ].slice(0, 6)
    : [];

  const leave = () => {
    signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dash-shell">
      <aside className={`dash-sidebar${drawer ? " is-open" : ""}`}>
        <div className="dash-sidebar__head">
          <Link to="/" className="brand brand--sidebar" aria-label="AI Tutor home">
            <span className="brand-mark" aria-hidden="true"><BrandMark /></span>
            <span className="brand-text">
              <span className="brand-word">AI Tutor</span>
              <span className="brand-tagline">Learn · Practice · Grow</span>
            </span>
          </Link>
          <button className="sidebar-close" type="button" onClick={() => setDrawer(false)} aria-label="Close navigation"><Close size={18} /></button>
        </div>

        <nav className="dash-nav" aria-label="Dashboard navigation">
          {primary.map((item) => <NavEntry key={item.label} item={item} onNavigate={() => setDrawer(false)} />)}
          <div className="dash-nav__divider" role="presentation" />
          {secondary.map((item) => <NavEntry key={item.label} item={item} onNavigate={() => setDrawer(false)} />)}
        </nav>

        <div className="dash-sidebar__foot">
          <div className="upgrade-card">
            <div className="upgrade-card__head">
              <span className="upgrade-card__crown"><Crown size={20} /></span>
              <strong>Upgrade to<br />Pro Plan</strong>
            </div>
            <p>Unlock unlimited courses &amp; premium AI tutor</p>
            <Link to="/#pricing" className="upgrade-card__button">Go Pro <ArrowRight size={13} /></Link>
          </div>

          <button
            className="side-profile"
            type="button"
            onClick={() => { navigate("/settings"); setDrawer(false); }}
            title="Open profile settings"
          >
            <span className="side-profile__avatar" aria-hidden="true">
              {displayName.charAt(0)}
              <i />
            </span>
            <span className="side-profile__text">
              <strong>{displayName}</strong>
              <small>Student</small>
            </span>
            <Chevron size={16} />
          </button>
        </div>
      </aside>
      {drawer && <button className="dash-scrim" type="button" aria-label="Close navigation" onClick={() => setDrawer(false)} />}

      <div className="dash-main">
        <div className="dash-bg" aria-hidden="true"><i /><i /><i /></div>

        <header className="dash-topbar">
          <button className="topbar-menu" type="button" onClick={() => setDrawer(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="topbar-search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              placeholder="Search courses, topics, or ask anything..."
              aria-label="Search pages, roles and skills"
              onFocus={() => setShowResults(true)}
              onChange={(event) => { setQuery(event.target.value); setShowResults(true); }}
              onBlur={() => window.setTimeout(() => setShowResults(false), 160)}
            />
            <kbd aria-hidden="true">⌘ K</kbd>
            {showResults && matches.length > 0 && (
              <div className="search-results">
                {matches.map((match, index) => (
                  <button key={`${match.label}-${index}`} type="button" onMouseDown={() => { navigate(match.to); setShowResults(false); setQuery(""); }}>
                    <span>{match.type}</span>{match.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="topbar-actions">
            <div className="theme-switch" role="group" aria-label="Color theme">
              <button type="button" className={theme === "light" ? "is-active" : ""} onClick={() => setTheme("light")} aria-label="Light theme" aria-pressed={theme === "light"} title="Light theme"><Sun size={16} /></button>
              <button type="button" className={theme === "dark" ? "is-active" : ""} onClick={() => setTheme("dark")} aria-label="Dark theme" aria-pressed={theme === "dark"} title="Dark theme"><Moon size={16} /></button>
            </div>

            <button
              className={`topbar-icon has-dot${showBell ? " is-open" : ""}`}
              type="button"
              aria-label="Notifications"
              aria-expanded={showBell}
              onClick={() => { setShowBell((open) => !open); setShowProfile(false); }}
            >
              <Bell size={19} />{!bellRead && <i />}
            </button>
            {showBell && (
              <div className="notify-menu">
                <div className="notify-menu__head">
                  <strong>Notifications</strong>
                  <button type="button" onClick={() => setBellRead(true)} disabled={bellRead}>{bellRead ? "All read" : "Mark all read"}</button>
                </div>
                <button type="button" className="notify-item" onClick={() => { navigate("/classroom"); setShowBell(false); }}>
                  <span className="notify-item__icon"><Spark size={16} /></span>
                  <span><strong>Live AI tutor is online</strong><small>Ask a question by voice or open the classroom.</small></span>
                </button>
                <button type="button" className="notify-item" onClick={() => { navigate("/dashboard"); setShowBell(false); }}>
                  <span className="notify-item__icon"><Book size={16} /></span>
                  <span><strong>{paths?.paths.length ?? 0} learning path{paths?.paths.length === 1 ? "" : "s"} saved</strong><small>Your next lesson is waiting on the dashboard.</small></span>
                </button>
                <button type="button" className="notify-menu__foot" onClick={() => { setBellRead(true); setShowBell(false); }}>Close</button>
              </div>
            )}

            <button className="topbar-user" type="button" onClick={() => { setShowProfile((open) => !open); setShowBell(false); }} aria-expanded={showProfile}>
              <span className="avatar">{displayName.charAt(0)}<i /></span>
              <span className="topbar-user__text"><strong>{displayName}</strong><small>Student</small></span>
              <Chevron size={16} />
            </button>
            {showProfile && (
              <div className="profile-menu">
                <div><strong>{user?.email}</strong><small>{paths?.paths.length ?? 0} saved path(s)</small></div>
                <button type="button" onClick={() => { navigate("/onboarding"); setShowProfile(false); }}><Settings size={16} /> Edit profile</button>
                <button type="button" onClick={() => { navigate("/settings"); setShowProfile(false); }}><Settings size={16} /> Preferences</button>
                <button type="button" onClick={leave}><LogOut size={16} /> Sign out</button>
              </div>
            )}
          </div>
        </header>

        <main className="dash-content">
          <ServiceBanner />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
