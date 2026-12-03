// Figma table: muted header row, hairline row dividers. The wrapper scrolls on narrow screens instead of clipping.
export const tableStyles = {
  scroll: "overflow-x-auto",
  table: "w-full border-collapse text-left text-sm",
  head: "border-y border-border-strong bg-zinc-50 text-[13px] font-normal text-text-secondary",
  headCell: "px-4 py-3 font-normal first:pl-5 last:pr-5",
  // Colour sits on the row so a cell can override it without competing utilities.
  row: "border-b border-border-default last:border-b-0 align-top text-text-primary",
  cell: "px-4 py-3.5 first:pl-5 last:pr-5",
  numeric: "text-right tabular-nums whitespace-nowrap",
};
