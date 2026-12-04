import type { ReactNode } from "react";

// Figma input: 40px, hairline border, red border when the field is invalid.
export const inputStyles =
  "h-10 w-full rounded-lg border border-border-strong bg-bg-card px-3 text-sm text-text-primary placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-primary aria-invalid:border-status-danger-text";

type FieldProps = {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  // Receives the ids to put in the control's aria-describedby.
  children: (describedBy: string | undefined) => ReactNode;
};

export function Field({ id, label, optional = false, hint, error, className = "", children }: FieldProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-text-primary">
        {label}
        {optional && <span className="font-normal text-text-tertiary"> (optional)</span>}
      </label>
      {children(describedBy)}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-text-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-status-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
