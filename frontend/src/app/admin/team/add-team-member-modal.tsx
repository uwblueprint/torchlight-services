"use client";

import { useActionState, useEffect, useRef, useState, type MouseEvent } from "react";
import type { UserRole } from "@/lib/api/types";
import { inviteWorkerAction } from "./actions";
import { initialInviteFormState, type InviteField } from "./form-state";
import { CloseIcon, MailIcon, SearchIcon, UserIcon } from "./team-icons";

const fieldLabels: Record<InviteField, string> = {
  email: "Email",
  display_name: "Name",
  role: "Role",
};

const permissionRows = [
  { area: "Receipts", detail: "Review, approve and export" },
  { area: "Funding", detail: "Budgets and category limits" },
  { area: "Participants", detail: "All participants and their funding" },
  { area: "Passport workers", detail: "Add, edit and archive workers" },
  { area: "Admins", detail: "Add, edit and archive admins" },
];

type AddTeamMemberModalProps = {
  approvedDomains: string[];
  onClose: () => void;
  /** Hands the recorded result to the directory, which closes the modal and shows a toast. */
  onInvited: (message: string) => void;
};

export function AddTeamMemberModal({ approvedDomains, onClose, onInvited }: AddTeamMemberModalProps) {
  const [state, formAction, pending] = useActionState(inviteWorkerAction, initialInviteFormState);
  const [role, setRole] = useState<UserRole>("passport_worker");
  const [email, setEmail] = useState("");
  // Two inputs, one stored name: the action joins these into `display_name`.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(pending);
  const invitedRef = useRef(false);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      // Dismissal is ignored mid-submit so the result message is not lost.
      if (event.key === "Escape") {
        if (!pendingRef.current) onClose();
        return;
      }
      if (event.key !== "Tab" || !modalRef.current) return;

      const focusable = [...modalRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]",
      )].filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (state.status === "error") summaryRef.current?.focus();
  }, [state]);

  // The success message belongs in the directory toast, so report it once and let the parent close.
  useEffect(() => {
    if (state.status !== "success" || invitedRef.current) return;
    invitedRef.current = true;
    onInvited(state.message);
  }, [state, onInvited]);

  const emailError = state.fieldErrors.email;
  const displayNameError = state.fieldErrors.display_name;
  const roleError = state.fieldErrors.role;
  const errorEntries = (Object.keys(state.fieldErrors) as InviteField[])
    .map((field) => [field, state.fieldErrors[field]] as const)
    .filter(([, message]) => Boolean(message));
  const domainList = approvedDomains.length > 0 ? approvedDomains.join(", ") : "none configured";
  const canSubmit = email.trim().length > 0
    && firstName.trim().length > 0
    && lastName.trim().length > 0
    && !pending;

  function closeFromBackdrop(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !pending) onClose();
  }

  const worker = role === "passport_worker";

  return <div className="team-modal-backdrop" onMouseDown={closeFromBackdrop}>
    <section
      aria-labelledby="add-team-member-title"
      aria-modal="true"
      className="team-modal"
      ref={modalRef}
      role="dialog"
    >
      <header className="team-modal-head">
        <h2 id="add-team-member-title">Add team member</h2>
        <button aria-label="Close add team member" className="team-modal-close" onClick={onClose} type="button">
          <CloseIcon />
        </button>
      </header>

      <form action={formAction} noValidate>
          <div className="team-modal-body">
            {state.status === "error" && (
              <div
                aria-live="polite"
                className="team-modal-message is-error"
                ref={summaryRef}
                role="alert"
                tabIndex={-1}
              >
                <strong>Check the form</strong>
                <p>{state.message}</p>
                {errorEntries.length > 0 && <ul>
                  {errorEntries.map(([field, message]) => (
                    <li key={field}><strong>{fieldLabels[field]}:</strong> {message}</li>
                  ))}
                </ul>}
              </div>
            )}

            <div aria-label="Role" className="team-role-toggle" role="group">
              <button
                aria-pressed={worker}
                className={worker ? "is-active" : undefined}
                onClick={() => setRole("passport_worker")}
                type="button"
              >
                Passport worker
              </button>
              <button
                aria-pressed={!worker}
                className={!worker ? "is-active" : undefined}
                onClick={() => setRole("admin")}
                type="button"
              >
                Admin
              </button>
              <input name="role" type="hidden" value={role} />
            </div>
            {roleError && <p className="team-field-error">{roleError}</p>}

            <div className="team-form-grid">
              <div className="team-field">
                <label htmlFor="team-member-first-name">First name</label>
                <input
                  aria-describedby={displayNameError ? "team-member-name-error" : undefined}
                  aria-invalid={displayNameError ? true : undefined}
                  aria-required="true"
                  autoComplete="given-name"
                  id="team-member-first-name"
                  name="first_name"
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="e.g. Avery"
                  ref={nameRef}
                  required
                  type="text"
                  value={firstName}
                />
              </div>

              <div className="team-field">
                <label htmlFor="team-member-last-name">Last name</label>
                <input
                  aria-describedby={displayNameError ? "team-member-name-error" : undefined}
                  aria-invalid={displayNameError ? true : undefined}
                  aria-required="true"
                  autoComplete="family-name"
                  id="team-member-last-name"
                  name="last_name"
                  onChange={(event) => setLastName(event.target.value)}
                  placeholder="e.g. Example"
                  required
                  type="text"
                  value={lastName}
                />
              </div>
              {displayNameError && <p className="team-field-error team-field-wide" id="team-member-name-error">{displayNameError}</p>}

              <div className="team-field team-field-wide">
                <label htmlFor="team-member-email">Email</label>
                <input
                  aria-describedby={emailError ? "team-member-email-hint team-member-email-error" : "team-member-email-hint"}
                  aria-invalid={emailError ? true : undefined}
                  aria-required="true"
                  autoComplete="email"
                  id="team-member-email"
                  inputMode="email"
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@torchlight.example"
                  required
                  type="email"
                  value={email}
                />
                <p className="team-field-hint" id="team-member-email-hint">Approved domains: {domainList}.</p>
                {emailError && <p className="team-field-error" id="team-member-email-error">{emailError}</p>}
              </div>
            </div>

            {worker ? (
              <>
                <div className="team-field">
                  <label htmlFor="team-member-participants">
                    Assign participants <span className="team-optional">(optional)</span>
                  </label>
                  <div className="team-assign-field">
                    <SearchIcon />
                    <input
                      aria-describedby="team-member-participants-hint"
                      disabled
                      id="team-member-participants"
                      placeholder="Assign after the invitation"
                      type="search"
                    />
                  </div>
                  <p className="team-field-hint" id="team-member-participants-hint">
                    Participant assignments are managed from the participant workspace once the account exists.
                  </p>
                </div>
                <div className="team-modal-note">
                  <UserIcon />
                  <p>Passport workers can add receipts, hours and mileage, and see funding for the participants assigned to them.</p>
                </div>
              </>
            ) : (
              <>
                <div className="team-permissions">
                  <div className="team-permissions-head">
                    <div>
                      <strong>Permissions</strong>
                      <p>Choose what this admin can see and change, or pick a preset.</p>
                    </div>
                    <select aria-label="Permission preset" defaultValue="standard" disabled>
                      <option value="standard">Preset: Standard</option>
                    </select>
                  </div>
                  <button
                    aria-controls="team-permissions-matrix"
                    aria-expanded={permissionsOpen}
                    className="team-permissions-toggle"
                    onClick={() => setPermissionsOpen((open) => !open)}
                    type="button"
                  >
                    {permissionsOpen ? "Hide additional permissions" : "Edit additional permissions"}
                  </button>
                  {permissionsOpen && <fieldset className="team-permissions-matrix" disabled id="team-permissions-matrix">
                    <legend className="onboarding-sr-only">Admin permissions</legend>
                    <div className="team-permissions-table">
                      <div className="team-permissions-row is-head" aria-hidden="true">
                        <span>Area</span>
                        <span>Access</span>
                      </div>
                      {permissionRows.map((row) => <div className="team-permissions-row" key={row.area}>
                        <div><strong>{row.area}</strong><span>{row.detail}</span></div>
                        <select aria-label={`${row.area} access`} defaultValue="pending">
                          <option value="pending">Pending</option>
                        </select>
                      </div>)}
                    </div>
                    <p className="team-field-hint">
                      Permission presets are not available yet; new admins get standard access.
                    </p>
                  </fieldset>}
                </div>
                <div className="team-modal-note">
                  <UserIcon />
                  <p>Admins manage staff, participant records, funding, and receipt review. Access is checked on the server.</p>
                </div>
              </>
            )}
          </div>

          <footer className="team-modal-footer">
            <button className="team-modal-cancel" onClick={onClose} type="button">Cancel</button>
            <button className="team-modal-submit" disabled={!canSubmit} type="submit">
              <MailIcon />
              {pending ? "Recording…" : "Record invite"}
            </button>
          </footer>
      </form>
    </section>
  </div>;
}
