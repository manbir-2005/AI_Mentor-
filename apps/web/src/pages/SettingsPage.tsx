import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { apiFetch, ApiClientError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AsyncState } from "../components/AsyncState";
import { Check, Crown, Moon, Sun } from "../components/Icons";
import { useTheme } from "../hooks/useTheme";

interface Profile { qualification: string; yearOfStudy: number; targetRole: string; languagesAndTools: string[]; syllabusSubjects: string[]; formProgress: number }

export function SettingsPage() {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const profile = useQuery({ queryKey: ["onboarding"], queryFn: () => apiFetch<Profile>("/onboarding/form"), retry: false });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [displayName, setDisplayName] = useState(() => localStorage.getItem("ai-mentor.displayName") ?? "");
  const [nameSaved, setNameSaved] = useState(false);

  const saveDisplayName = (event: FormEvent) => {
    event.preventDefault();
    const next = displayName.trim();
    if (next) localStorage.setItem("ai-mentor.displayName", next);
    else localStorage.removeItem("ai-mentor.displayName");
    setDisplayName(next);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await apiFetch("/auth/password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });
      setMessage("Password updated."); setCurrentPassword(""); setNewPassword("");
    } catch (cause) {
      setMessage(cause instanceof ApiClientError ? cause.message : "Could not update your password.");
    } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <header className="page-head"><div><p className="eyebrow">Settings</p><h1>Your account and preferences</h1><p className="page-lead">Profile details come from your onboarding record. Preferences are stored on this device.</p></div></header>
      <div className="two-column">
        <section className="surface">
          <p className="surface__label">Student profile</p>
          <AsyncState loading={profile.isPending} error={profile.error} empty={!profile.data} emptyTitle="Profile not started" onRetry={() => void profile.refetch()}>
            {profile.data && (
              <dl className="detail-list">
                <div><dt>Email</dt><dd>{user?.email}</dd></div>
                <div><dt>Qualification</dt><dd>{profile.data.qualification}</dd></div>
                <div><dt>Year of study</dt><dd>{profile.data.yearOfStudy}</dd></div>
                <div><dt>Target role</dt><dd>{profile.data.targetRole}</dd></div>
                <div><dt>Languages &amp; tools</dt><dd>{profile.data.languagesAndTools.join(", ") || "None selected"}</dd></div>
              </dl>
            )}
          </AsyncState>
        </section>
        <section className="surface">
          <p className="surface__label">Preferences</p>
          <form className="settings-form" onSubmit={saveDisplayName} style={{ marginBottom: "1rem" }}>
            <label className="field">Display name
              <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Enter your name" maxLength={32} />
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
              <button type="submit" className="button button--small">Save name</button>
              {nameSaved && <small className="muted">Saved</small>}
            </div>
          </form>
          <div className="preference-row"><div><strong>Appearance</strong><small className="muted">Currently {theme} mode</small></div><button type="button" className="button button--small" onClick={toggle}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === "dark" ? "light" : "dark"}</button></div>
          <div className="preference-row"><div><strong>Session</strong><small className="muted">Signed in as {user?.email}</small></div><button type="button" className="button button--small button--quiet" onClick={signOut}>Sign out</button></div>
        </section>
      </div>
      <div className="two-column section-gap">
        <section className="surface">
          <p className="surface__label">Security</p>
          <form className="settings-form" onSubmit={(event) => void changePassword(event)}>
            {message && <p className={message.includes("updated") ? "form-success" : "form-error"} role="status">{message}</p>}
            <label className="field">Current password<input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label>
            <label className="field">New password<input type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
            <button className="button button--small" type="submit" disabled={busy}>{busy ? "Updating..." : "UPDATE PASSWORD"}</button>
          </form>
        </section>
        <section className="surface">
          <p className="surface__label">Subscription</p>
          <h2>Foundation plan</h2>
          <p className="muted">Phase 1 includes personalized paths, quizzes, saved lessons and the AI tutor. Voice tutor is available in supported browsers; video and mentor studio are Phase 2.</p>
          <ul className="feature-list"><li><Check size={15} /> Personalized learning paths</li><li><Check size={15} /> AI-generated lessons and quizzes</li><li><Check size={15} /> Live text tutor</li></ul>
          <span className="recommended__badge"><Crown size={14} /> PRO IN PHASE 2</span>
        </section>
      </div>
    </div>
  );
}
