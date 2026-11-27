import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="flex-none">
      <rect width="32" height="32" rx="8" fill="#2563EB" />
      <path d="M9.5 23h13.2a5 5 0 0 0 .9-9.92A7 7 0 0 0 10.4 14.1 4.6 4.6 0 0 0 9.5 23z" fill="#fff" />
      <path d="M11.5 20.5h3v-2.5h3v-2.5h3.5" fill="none" stroke="#2563EB" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "quiet"; icon?: ReactNode };

export function Button({ variant = "ghost", icon, className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex h-8 flex-none items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap",
        "transition-[background-color,border-color,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60",
        variant === "primary" && "bg-primary text-on-primary hover:opacity-90",
        variant === "ghost" && "border border-control bg-sheet text-ink hover:bg-raised",
        variant === "quiet" && "text-muted hover:bg-active hover:text-ink",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function LinkButton({ href, icon, children, className, primary }: { href: string; icon?: ReactNode; children: ReactNode; className?: string; primary?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className={cx(
        "inline-flex h-8 flex-none items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 active:translate-y-px",
        primary ? "bg-primary text-on-primary hover:opacity-90" : "border border-control bg-sheet text-ink hover:bg-raised",
        className,
      )}
    >
      {children}
      {icon}
    </a>
  );
}

export function Select({ label, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className={cx("relative inline-flex flex-none", className)}>
      <span className="sr-only">{label}</span>
      <select
        {...rest}
        className="h-8 w-full cursor-pointer appearance-none rounded-md border border-control bg-sheet py-0 pr-7 pl-2.5 text-[13px] text-ink hover:bg-raised"
      >
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-faint" />
    </label>
  );
}

const PILL = {
  neutral: "bg-active text-muted",
  pos: "bg-pos-bg text-pos-ink",
  neg: "bg-neg-bg text-neg-ink",
  warn: "bg-warn-bg text-warn-ink",
  accent: "bg-accent-soft text-accent-ink",
};

export function Pill({ tone = "neutral", children }: { tone?: keyof typeof PILL; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-5 flex-none items-center rounded px-1.5 text-[12px] leading-none font-medium whitespace-nowrap", PILL[tone])}>
      {children}
    </span>
  );
}

/** Flat grey bar standing in for a value while loading; keeps the final layout. */
export function Bar({ w, h = 12 }: { w: number | string; h?: number }) {
  return <span className="inline-block rounded-sm bg-active align-middle" style={{ width: w, height: h }} />;
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "neg"; children: ReactNode }) {
  return (
    <div
      role="status"
      className={cx(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px]",
        tone === "warn" ? "border-warn-line bg-warn-bg text-warn-ink" : "border-transparent bg-neg-bg text-neg-ink",
      )}
    >
      {children}
    </div>
  );
}
