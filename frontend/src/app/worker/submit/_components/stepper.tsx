import type { ReactNode } from "react";

export const steps = [
  { id: "upload", label: "Upload" },
  { id: "details", label: "Details" },
  { id: "review", label: "Review" },
] as const;

export type Step = (typeof steps)[number]["id"];

// Figma "Add a receipt" stepper: numbered circles joined by a line that turns blue once passed.
export function Stepper({ current }: { current: Step }) {
  const currentIndex = steps.findIndex((step) => step.id === current);
  return (
    <ol className="flex items-start justify-center gap-2 border-b border-border-default px-5 py-4">
      {steps.map((step, index) => {
        const reached = index <= currentIndex;
        return (
          <li key={step.id} aria-current={index === currentIndex ? "step" : undefined} className="flex items-start gap-2">
            {index > 0 && <span aria-hidden="true" className={`mt-3 h-px w-8 sm:w-12 ${reached ? "bg-brand-primary" : "bg-border-strong"}`} />}
            <span className="flex w-14 flex-col items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`grid size-6 place-items-center rounded-full text-xs font-medium ${
                  reached ? "bg-brand-primary text-white" : "border border-border-strong bg-bg-card text-text-secondary"
                }`}
              >
                {index + 1}
              </span>
              <span className={`text-[13px] ${index === currentIndex ? "font-medium text-text-primary" : "text-text-secondary"}`}>
                <span className="sr-only">Step {index + 1}: </span>
                {step.label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Figma modal footer: secondary action on the left, primary actions on the right.
export function StepFooter({ back, children }: { back?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-default bg-zinc-50 px-5 py-4">
      <div>{back}</div>
      <div className="flex flex-wrap justify-end gap-2">{children}</div>
    </div>
  );
}
