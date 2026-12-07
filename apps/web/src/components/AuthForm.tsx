import type { AuthResponse } from "@ai-mentor/shared";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiFetch, ApiClientError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ArrowRight, Check, Lock, Mail, Spark } from "./Icons";

type Mode = "login" | "register";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(email: string, password: string, mode: Mode) {
  const errors: { email?: string; password?: string } = {};
  if (!emailPattern.test(email)) errors.email = "Enter a valid email address.";
  if (password.length < 8) errors.password = "Use at least 8 characters.";
  if (mode === "register" && !/[A-Za-z]/.test(password)) errors.password = "Include at least one letter.";
  return errors;
}

/** One form for both /login and /register; the API decides profile routing (FR-A01). */
export function AuthForm({ mode }: { mode: Mode }) {
  const isRegister = mode === "register";
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<{ email?: string; password?: string }>({});
  const from = (location.state as { from?: string } | null)?.from;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issues = validate(email, password, mode);
    setFields(issues);
    if (Object.keys(issues).length) return;

    setBusy(true);
    setError("");
    try {
      const response = await apiFetch<AuthResponse>(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      signIn(response);
      navigate(response.user.hasProfile ? (from ?? "/dashboard") : "/onboarding", { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : "We couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-panel__inner">
          <p className="eyebrow">{isRegister ? "Begin here" : "Welcome back"}</p>
          <h1>{isRegister ? "Create your account" : "Good to see you again."}</h1>
          <p className="auth-panel__lead">
            {isRegister
              ? "A few details, a short quiz, and a plan that belongs to you. No credit card, no guesswork."
              : "Pick up where you left off. Your path and saved lessons are waiting."}
          </p>

          <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="field">
              <label htmlFor="auth-email">Email address</label>
              <div className="field__control">
                <Mail size={18} aria-hidden="true" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  aria-invalid={Boolean(fields.email)}
                  aria-describedby={fields.email ? "auth-email-error" : undefined}
                  onChange={(event) => { setEmail(event.target.value); setFields((f) => ({ ...f, email: undefined })); }}
                />
              </div>
              {fields.email && <p className="field__error" id="auth-email-error">{fields.email}</p>}
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="field__control">
                <Lock size={18} aria-hidden="true" />
                <input
                  id="auth-password"
                  type={visible ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  placeholder={isRegister ? "At least 8 characters" : "Your password"}
                  value={password}
                  aria-invalid={Boolean(fields.password)}
                  aria-describedby={fields.password ? "auth-password-error" : "auth-password-hint"}
                  onChange={(event) => { setPassword(event.target.value); setFields((f) => ({ ...f, password: undefined })); }}
                />
                <button type="button" className="field__toggle" onClick={() => setVisible((v) => !v)}>
                  {visible ? "Hide" : "Show"}
                </button>
              </div>
              {fields.password ? (
                <p className="field__error" id="auth-password-error">{fields.password}</p>
              ) : isRegister ? (
                <p className="field__hint" id="auth-password-hint">8 or more characters, with at least one letter.</p>
              ) : null}
            </div>

            <button className="button button--full button--large" type="submit" disabled={busy}>
              {busy ? <><span className="spinner spinner--small" aria-hidden="true" /> One moment…</> : <>{isRegister ? "Create account" : "Sign in"} <ArrowRight size={18} /></>}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? "Already have an account? " : "New here? "}
            <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create one free"}</Link>
          </p>
          <p className="auth-footnote"><Check size={14} /> Your answers and quiz results stay on our server, never in an AI prompt.</p>
        </div>
      </div>

      <aside className="auth-aside">
        <div className="auth-aside__inner">
          <p className="auth-aside__eyebrow"><Spark size={16} /> A plan you can trust</p>
          <blockquote>
            “The best learning path isn't the cleverest one. It's the one you can follow tomorrow morning.”
          </blockquote>
          <div className="auth-path" aria-hidden="true">
            <span className="is-done"><Check size={14} /></span>
            <i />
            <span className="is-next">2</span>
            <i />
            <span>3</span>
          </div>
          <ul className="auth-aside__facts">
            <li>Seven documented career paths</li>
            <li>Four skill levels, verified by quiz</li>
            <li>Lessons saved for later, always</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
