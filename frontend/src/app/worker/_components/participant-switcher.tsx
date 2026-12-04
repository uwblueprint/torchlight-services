"use client";

import Link from "next/link";
import { useState } from "react";
import type { ParticipantSummary } from "@/lib/api/types";
import { selectionHref, type Selection } from "@/lib/selection";

type ParticipantSwitcherProps = {
  participants: ParticipantSummary[];
  selection: Selection;
  basePath: string;
};

// Filters the already assignment-scoped list; it never widens what the API returned.
export function ParticipantSwitcher({ participants, selection, basePath }: ParticipantSwitcherProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? participants.filter(
        (participant) =>
          participant.display_name.toLowerCase().includes(needle) || participant.client_code?.toLowerCase().includes(needle),
      )
    : participants;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor="participant-search" className="text-sm font-medium text-text-primary">
        Participant
      </label>
      <input
        id="participant-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search by name or client code"
        className="h-10 w-full max-w-sm rounded-lg border border-border-strong bg-bg-card px-3 text-sm text-text-primary placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-primary"
      />
      {matches.length > 0 ? (
        <ul className="mt-1 flex flex-wrap gap-2">
          {matches.map((participant) => {
            const active = participant.id === selection.participantId;
            return (
              <li key={participant.id}>
                <Link
                  href={selectionHref(basePath, { ...selection, participantId: participant.id })}
                  aria-current={active ? "true" : undefined}
                  className={`flex flex-col rounded-lg border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                    active ? "border-brand-primary bg-brand-soft text-brand-pressed" : "border-border-strong bg-bg-card text-text-primary hover:bg-bg-chip"
                  }`}
                >
                  <span className="font-medium">{participant.display_name}</span>
                  <span className={`text-xs ${active ? "text-brand-pressed" : "text-text-secondary"}`}>{participant.client_code ?? "No client code"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p aria-live="polite" className="text-sm text-text-secondary">
          None of your participants match “{query.trim()}”.
        </p>
      )}
    </div>
  );
}
