import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { LogoMark } from "./Logo.tsx";

export function Header({ children, solid }: { children?: ReactNode; solid?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""} ${solid ? "solid" : ""}`}>
      <div className="container">
        <Link to="/" className="brand" aria-label="Handover home">
          <LogoMark />
          <span>Handover</span>
        </Link>
        <nav className="nav" aria-label="Main">
          {children ?? (
            <>
              <Link className="navlink hide-sm" to="/h/demo">Sample</Link>
              <Link className="navlink hide-sm" to="/privacy">Privacy</Link>
              <Link className="btn btn-primary btn-sm" to="/new">Create a handover</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <span>Handover · Built on Netlify AI Gateway and Netlify Database</span>
        <nav aria-label="Footer">
          <Link to="/new">Create</Link>
          <Link to="/h/demo">Sample handover</Link>
          <Link to="/privacy">About and privacy</Link>
        </nav>
      </div>
    </footer>
  );
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Handover` : "Handover · Hand over your work before you switch off";
  }, [title]);
}
