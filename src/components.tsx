import { AlertTriangle, Check, ChevronLeft, Github, LoaderCircle, X } from "lucide-react";
import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from "react";
import { Link } from "react-router-dom";

export function Rating({ value, label = true }: { value: number | null; label?: boolean }) {
  if (!value) return <span className="rating-unrated">Not rated</span>;
  return (
    <span className="rating" aria-label={`${value} out of 5: ${ratingName(value)}`}>
      <span aria-hidden="true">{"★".repeat(value)}{"☆".repeat(5 - value)}</span>
      {label && <small>{ratingName(value)}</small>}
    </span>
  );
}

export function ratingName(value: number) {
  return ["Broken", "Boots", "Major issues", "Playable", "Perfect"][value - 1] ?? "Unknown";
}

export function AppIcon({ src, name, large = false }: { src: string | null; name: string; large?: boolean }) {
  if (src) return <img className={`app-icon ${large ? "app-icon-large" : ""}`} src={src} alt="" />;
  return (
    <span className={`app-icon app-icon-placeholder ${large ? "app-icon-large" : ""}`} aria-hidden="true">
      {name.trim().slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

export function Button({ children, className = "", ...props }: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return <button className={`button ${className}`} {...props}>{children}</button>;
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return <div className="loading"><LoaderCircle size={22} className="spin" /> {label}</div>;
}

export function Notice({ type = "info", children }: PropsWithChildren<{ type?: "info" | "error" | "success" }>) {
  const Icon = type === "error" ? AlertTriangle : type === "success" ? Check : AlertTriangle;
  return <div className={`notice notice-${type}`}><Icon size={18} /> <div>{children}</div></div>;
}

export function Modal({ title, children, onClose, footer }: { title: string; children: ReactNode; onClose: () => void; footer?: ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={22} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>
  );
}

export function Field({ label, htmlFor, required, hint, children }: PropsWithChildren<{ label: string; htmlFor: string; required?: boolean; hint?: string }>) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}{required && <span className="required"> *</span>}</label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function BackLink({ to, children }: PropsWithChildren<{ to: string }>) {
  return <Link className="back-link" to={to}><ChevronLeft size={16} />{children}</Link>;
}

export function GitHubMark() {
  return <Github size={18} aria-hidden="true" />;
}
