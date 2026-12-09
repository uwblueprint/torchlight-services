import type { ReactNode } from "react";

type CardProps = { title?: string; description?: string; children: ReactNode };

export function Card({ title, description, children }: CardProps) {
  return (
    <section className="overflow-hidden rounded-xl border border-border-strong bg-bg-card">
      {title && (
        <header className="px-5 pt-5 pb-3">
          <h2 className="text-lg font-semibold tracking-tight text-text-primary">{title}</h2>
          {description && <p className="mt-1 text-[13px] text-text-secondary">{description}</p>}
        </header>
      )}
      {children}
    </section>
  );
}
