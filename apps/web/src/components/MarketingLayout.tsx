import { Link, Outlet } from "react-router-dom";
import { Brand } from "./Brand";
import { Moon, Sun } from "./Icons";
import { useTheme } from "../hooks/useTheme";

export function MarketingLayout() {
  const { theme, toggle } = useTheme();
  return (
    <div className="marketing-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="site-header__inner">
          <Brand />
          <nav aria-label="Main navigation" className="site-nav">
            <a href="/#product">Product</a>
            <a href="/#how">How it works</a>
            <a href="/#tutor-showcase">AI Tutor</a>
            <a href="/#pricing">Pricing</a>
            <a href="/#faq">FAQ</a>
          </nav>
          <div className="site-header__actions">
            <button className="topbar-icon" type="button" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link to="/login" className="text-link">Sign in</Link>
            <Link to="/register" className="button button--small">START LEARNING <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </header>
      <main id="main"><Outlet /></main>
      <footer className="site-footer">
        <div className="site-footer__inner">
          <div>
            <Brand />
            <p className="site-footer__note">A clearer path from what you know to where you want to go.</p>
          </div>
          <nav aria-label="Footer navigation" className="site-footer__links">
            <a href="/#product">Product</a>
            <a href="/#pricing">Pricing</a>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
          </nav>
          <p className="site-footer__meta">AI Tutor · Personalized AI learning · Built for real progress.</p>
        </div>
      </footer>
    </div>
  );
}
