// Figma "Button/Primary" and the outlined secondary button.
const base =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:opacity-60";

export const buttonStyles = {
  primary: `${base} bg-brand-primary text-white hover:bg-brand-pressed`,
  secondary: `${base} border border-border-strong bg-bg-card text-text-primary hover:bg-bg-chip`,
};
