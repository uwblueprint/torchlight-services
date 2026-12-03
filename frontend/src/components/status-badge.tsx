export type BadgeTone = "neutral" | "success" | "warning" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-bg-chip text-text-body",
  success: "bg-status-success-bg text-status-success-text",
  warning: "bg-status-warning-bg text-status-warning-text",
  danger: "bg-status-danger-bg text-status-danger-text",
};

// Colour is decoration only; the label carries the meaning.
export function StatusBadge({ tone, children }: { tone: BadgeTone; children: string }) {
  return <span className={`inline-flex rounded-md px-2 py-1 text-[13px] font-medium ${tones[tone]}`}>{children}</span>;
}
