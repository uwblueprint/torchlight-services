"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import type { OnboardingUser, UserRole } from "@/lib/api/types";
import { formatLastActive, formatTimestamp } from "@/lib/dates";
import { TRAINING_RECORDING_AVAILABLE, userStatusLabels } from "@/lib/onboarding";
import { AddTeamMemberModal } from "./add-team-member-modal";
import { ChevronRightIcon, CloseIcon, PlusIcon, SearchIcon } from "./team-icons";

type SortOrder = "alphabetical" | "recent";
type AttentionTone = "danger" | "success" | "warning" | "muted";
// The first two tabs are roles; deactivated accounts are pulled out into Archived, as in Figma.
type TeamTab = UserRole | "archived";

type TeamDirectoryProps = {
  users: OnboardingUser[];
  approvedDomains: string[];
};

const tabs: { key: TeamTab; label: string }[] = [
  { key: "passport_worker", label: "Passport workers" },
  { key: "admin", label: "Admins" },
  { key: "archived", label: "Archived" },
];

// The design pages the directory; ten rows keeps the table on one screen at 1440px.
const PAGE_SIZE = 10;

const emptyCopy: Record<TeamTab, { title: string; body: string }> = {
  passport_worker: {
    title: "No passport workers yet",
    body: "Add the first passport worker to start tracking onboarding and training.",
  },
  admin: {
    title: "No admins yet",
    body: "Add the first admin to start tracking onboarding and training.",
  },
  archived: {
    title: "No archived team members",
    body: "Deactivated accounts move here, so the active lists stay focused on current staff.",
  },
};

function inTab(user: OnboardingUser, tab: TeamTab): boolean {
  if (tab === "archived") return user.status === "deactivated";
  return user.role === tab && user.status !== "deactivated";
}

function attentionFor(user: OnboardingUser): { label: string; tone: AttentionTone } {
  if (user.status === "invited") return { label: "Invite pending", tone: "warning" };
  if (user.status === "suspended") return { label: "Sign-in paused", tone: "danger" };
  if (user.status === "deactivated") return { label: "Deactivated", tone: "muted" };
  if (user.role === "passport_worker" && user.open_assignment_count === 0) {
    return { label: "No participants", tone: "warning" };
  }
  if (!user.training_acknowledgement) {
    // Nothing can record the acknowledgment yet, so this states what the record holds rather than
    // asking for an action the UI cannot offer.
    return TRAINING_RECORDING_AVAILABLE
      ? { label: "Training due", tone: "warning" }
      : { label: "Training not recorded", tone: "muted" };
  }
  return { label: "On track", tone: "success" };
}

export function TeamDirectory({ users, approvedDomains }: TeamDirectoryProps) {
  const [activeTab, setActiveTab] = useState<TeamTab>("passport_worker");
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("alphabetical");
  const [page, setPage] = useState(1);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const closeInvite = useCallback(() => setInviteOpen(false), []);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Arrow keys move between the role tabs and take the selection with them, as a tablist should;
  // without this the tabs are only reachable one Tab stop at a time.
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    setActiveTab(tabs[next].key);
    setPage(1);
    tabRefs.current[next]?.focus();
  }

  // Figma closes the modal and confirms with a toast, so the invite result lives out here.
  const handleInvited = useCallback((message: string) => {
    setInviteOpen(false);
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const counts = useMemo(() => ({
    passport_worker: users.filter((user) => inTab(user, "passport_worker")).length,
    admin: users.filter((user) => inTab(user, "admin")).length,
    archived: users.filter((user) => inTab(user, "archived")).length,
  }), [users]);

  const rows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = users.filter((user) => {
      if (!inTab(user, activeTab)) return false;
      if (!normalizedQuery) return true;
      return user.display_name.toLowerCase().includes(normalizedQuery)
        || user.email.toLowerCase().includes(normalizedQuery);
    });

    return filtered.toSorted((a, b) => {
      if (sortOrder === "recent") return b.invited_at.localeCompare(a.invited_at);
      return a.display_name.localeCompare(b.display_name);
    });
  }, [activeTab, query, sortOrder, users]);

  // Paging runs over the rows the directory already holds, so the footer count always matches
  // what the table is showing. Each filter control resets to the first page as it changes.
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(firstRow, firstRow + PAGE_SIZE);
  // "Showing 1–4 of 4", but a lone row reads better as "Showing 1 of 1".
  const rangeLabel = `${firstRow + 1}${visibleRows.length > 1 ? `–${firstRow + visibleRows.length}` : ""} of ${rows.length}`;

  const tabCount = counts[activeTab];
  const emptyTab = tabCount === 0;
  const emptySearch = !emptyTab && rows.length === 0;
  const canAdd = activeTab !== "archived";

  return <>
    <header className="team-header">
      <div className="team-header-copy">
        <h1>Team</h1>
      </div>
      <div className="team-header-actions">
        <button className="team-add-button" onClick={() => setInviteOpen(true)} type="button">
          <PlusIcon />
          Add team member
        </button>
      </div>
    </header>

    <section className="team-panel" aria-labelledby="team-directory-title">
      <h2 className="onboarding-sr-only" id="team-directory-title">Team directory</h2>

      <div className="team-tabs" role="tablist" aria-label="Team roles">
        {tabs.map((tab, index) => {
          const selected = activeTab === tab.key;
          return <button
            aria-controls={selected ? `team-panel-${tab.key}` : undefined}
            aria-selected={selected}
            className={`team-tab${selected ? " is-active" : ""}`}
            id={`team-tab-${tab.key}`}
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setPage(1);
            }}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            ref={(element) => { tabRefs.current[index] = element; }}
            role="tab"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            {tab.label}
            <span className="team-tab-count">{counts[tab.key]}</span>
          </button>;
        })}
      </div>

      <div
        aria-labelledby={`team-tab-${activeTab}`}
        className="team-panel-body"
        id={`team-panel-${activeTab}`}
        role="tabpanel"
      >
        <div className="team-toolbar">
          <label className="team-search">
            <SearchIcon />
            <span className="onboarding-sr-only">Search team members</span>
            <input
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search by name or email"
              type="search"
              value={query}
            />
          </label>
          <label className="team-sort">
            <span>Sort:</span>
            <select
              aria-label="Sort team members"
              onChange={(event) => {
                setSortOrder(event.target.value as SortOrder);
                setPage(1);
              }}
              value={sortOrder}
            >
              <option value="alphabetical">Alphabetical</option>
              <option value="recent">Recently invited</option>
            </select>
          </label>
        </div>

        {emptyTab ? (
          <div className="team-empty">
            <h3>{emptyCopy[activeTab].title}</h3>
            <p>{emptyCopy[activeTab].body}</p>
            {canAdd && <button className="team-empty-action" onClick={() => setInviteOpen(true)} type="button">
              <PlusIcon />
              Add team member
            </button>}
          </div>
        ) : emptySearch ? (
          <div className="team-empty">
            <h3>No team members match “{query.trim()}”</h3>
            <p>Try a different name or email address.</p>
            <button className="team-empty-action" onClick={() => setQuery("")} type="button">Clear search</button>
          </div>
        ) : (
          <>
            <p className="team-scroll-hint">Scroll sideways to see every column.</p>
            <div className="team-table-wrap">
              <table className="team-table">
                <caption className="onboarding-sr-only">
                  {activeTab === "archived"
                    ? "Archived team members"
                    : activeTab === "admin" ? "Admin accounts" : "Passport worker accounts"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Participants</th>
                    <th scope="col">Needs attention</th>
                    <th scope="col">Last active</th>
                    <th scope="col"><span className="onboarding-sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((user) => {
                    const attention = attentionFor(user);
                    return <tr key={user.id}>
                      <td>
                        <Link className="team-person-name" href={`/admin/team/${user.id}`}>{user.display_name}</Link>
                      </td>
                      <td><span className="team-email">{user.email}</span></td>
                      <td>
                        {user.role === "admin"
                          ? <span className="team-not-applicable">—</span>
                          : <span>{user.open_assignment_count} participant{user.open_assignment_count === 1 ? "" : "s"}</span>}
                      </td>
                      <td>
                        <span className={`team-attention is-${attention.tone}`}>{attention.label}</span>
                      </td>
                      <td>
                        {user.last_active_at
                          ? <time
                            className="team-last-update"
                            dateTime={user.last_active_at}
                            title={formatTimestamp(user.last_active_at)}
                          >
                            {formatLastActive(user.last_active_at)}
                          </time>
                          : <span className="team-last-update">{formatLastActive(null)}</span>}
                        <span className="team-last-update-label">
                          {user.training_acknowledgement ? "Training" : userStatusLabels[user.status]}
                        </span>
                      </td>
                      <td>
                        <Link
                          aria-label={`Open ${user.display_name}'s onboarding`}
                          className="team-row-chevron"
                          href={`/admin/team/${user.id}`}
                        >
                          <ChevronRightIcon />
                        </Link>
                      </td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            <div className="team-table-footer">
              <p className="team-result-count" role="status">
                Showing {rangeLabel}
              </p>
              <nav aria-label="Team pages" className="team-pagination">
                <button
                  aria-label="Previous page"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                  type="button"
                >
                  ‹
                </button>
                <span aria-current="page">{currentPage}</span>
                <button
                  aria-label="Next page"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage(currentPage + 1)}
                  type="button"
                >
                  ›
                </button>
              </nav>
            </div>
          </>
        )}
      </div>
    </section>

    {inviteOpen && <AddTeamMemberModal approvedDomains={approvedDomains} onClose={closeInvite} onInvited={handleInvited} />}

    {toast && <div className="team-toast" role="status">
      <span className="team-toast-mark" aria-hidden="true">✓</span>
      <p>{toast}</p>
      <button aria-label="Dismiss notification" className="team-toast-close" onClick={() => setToast(null)} type="button">
        <CloseIcon />
      </button>
    </div>}
  </>;
}
