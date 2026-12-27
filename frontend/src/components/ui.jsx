/* Shared building blocks for every SPARK screen.
   Colours come from src/styles/theme.css (bg-brand, text-ink, border-line, ...). */
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";

export const DISPLAY = "font-[family-name:var(--font-display)]";

/* Result colours used by the questionnaire and video results (backend sends green / yellow / red) */
export const TONES = {
  green: { text: "text-ok", soft: "bg-ok-soft", bar: "bg-ok", border: "border-ok/25" },
  yellow: { text: "text-warn", soft: "bg-warn-soft", bar: "bg-marigold", border: "border-warn/25" },
  red: { text: "text-danger", soft: "bg-danger-soft", bar: "bg-danger", border: "border-danger/25" },
};
export const tone = (color) => TONES[color] || TONES.yellow;

export function Card({ children, className = "", ...props }) {
  return (
    <div className={`rounded-xl border-2 border-line bg-surface p-6 md:p-8 ${className}`} {...props}>
      {children}
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border-2 border-line bg-surface text-ink hover:border-ink",
  ghost: "text-muted hover:bg-brand-soft hover:text-ink",
  danger: "bg-danger text-white hover:brightness-95",
  call: "bg-marigold text-ink hover:brightness-95",
};

export function Button({ variant = "primary", size = "md", className = "", children, ...props }) {
  const sizes = { sm: "h-9 px-3.5 text-xs", md: "h-11 px-5 text-sm", lg: "h-12 px-6 text-[15px]" };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ children, loading, loadingText, className = "", ...props }) {
  return (
    <Button size="lg" disabled={loading} className={`w-full ${className}`} {...props}>
      {loading ? loadingText : children}
    </Button>
  );
}

export function Eyebrow({ children, className = "" }) {
  return (
    <p className={`text-xs font-semibold uppercase tracking-[0.14em] text-muted ${className}`}>{children}</p>
  );
}

export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className={`${DISPLAY} mt-1.5 text-3xl font-bold tracking-tight text-ink sm:text-4xl`}>{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-[15px] leading-7 text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function BackLink({ onClick, children = "Back" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-ink"
    >
      <ArrowLeft size={16} />
      {children}
    </button>
  );
}

export function Bar({ value, className = "bg-brand", height = "h-2" }) {
  return (
    <div className={`${height} overflow-hidden rounded-full bg-brand-soft`}>
      <div
        className={`h-full rounded-full transition-all duration-700 ${className}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function Badge({ color, children, className = "" }) {
  const t = tone(color);
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${t.soft} ${t.text} ${className}`}>
      {children}
    </span>
  );
}

export function Loading({ label = "Loading..." }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-muted">
      <Loader2 size={26} className="animate-spin text-ink" />
      <p className="mt-3 text-sm">{label}</p>
    </div>
  );
}

/* Text input with label. Pass type="password" to get a show/hide button. */
export function Field({ label, type = "text", hint, ...props }) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";

  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>
      <span className="relative block">
        <input
          type={isPassword && show ? "text" : type}
          className="h-12 w-full rounded-[10px] border-2 border-line bg-surface px-3.5 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </span>
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/* Error / success / warning message box */
export function Notice({ type = "error", children, className = "" }) {
  if (!children) return null;
  const styles = {
    error: "border-danger/25 bg-danger-soft text-danger",
    success: "border-ok/25 bg-ok-soft text-ok",
    warning: "border-warn/25 bg-warn-soft text-warn",
    info: "border-line bg-paper text-muted",
  };
  return (
    <div role="status" className={`rounded-[10px] border-2 px-3.5 py-2.5 text-sm ${styles[type]} ${className}`}>
      {children}
    </div>
  );
}

/* "17 Dec 2026, 21:45" */
export const formatDateTime = (iso) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
