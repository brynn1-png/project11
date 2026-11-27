"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Package, Plus, Trash, UserMinus, UserPlus, Warning } from "@phosphor-icons/react";
import { createStaffAccount, removeInactiveStaffAccount, updateStaffAccount } from "@/app/staff/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { APP_ROLES, formatRole, type AppRole } from "@/lib/auth/permissions";
import type { UserProfile } from "@/lib/types";

type AccountDraft = {
  profileId: string;
  fullName: string;
  role: AppRole;
  status: "active" | "inactive";
};

const emptyAccountForm = { fullName: "", email: "", password: "", role: "cashier" as AppRole };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="grid place-items-center px-5 py-12 text-center"><span className="grid size-12 place-items-center rounded-2xl bg-[var(--muted)] text-[var(--muted-foreground)]"><Package size={23} /></span><h3 className="mt-4 font-bold">{title}</h3><p className="mt-1 max-w-sm text-sm text-[var(--muted-foreground)]">{text}</p></div>;
}

export function StaffAccountsView({
  users,
  usersError,
  currentUserId,
  canManage,
  notify,
}: {
  users: UserProfile[];
  usersError: string | null;
  currentUserId: string;
  canManage: boolean;
  notify: (message: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [accountForm, setAccountForm] = useState(emptyAccountForm);
  const [accountError, setAccountError] = useState("");
  const [draft, setDraft] = useState<AccountDraft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [accountMode, setAccountMode] = useState<"current" | "archived">("current");
  const [removalTarget, setRemovalTarget] = useState<UserProfile | null>(null);
  const [removalConfirmation, setRemovalConfirmation] = useState("");
  const [removalError, setRemovalError] = useState("");

  const sorted = useMemo(
    () => [...users].sort((left, right) => Number(right.role === "administrator") - Number(left.role === "administrator") || left.fullName.localeCompare(right.fullName)),
    [users],
  );
  const visibleUsers = useMemo(() => sorted.filter((user) => accountMode === "archived" ? Boolean(user.archivedAt) : !user.archivedAt), [accountMode, sorted]);

  function startAdding() {
    setAdding(true);
    setAccountForm(emptyAccountForm);
    setAccountError("");
  }

  function addAccount(event: React.FormEvent) {
    event.preventDefault();
    setAccountError("");
    startTransition(async () => {
      const result = await createStaffAccount(accountForm);
      if (!result.ok) {
        setAccountError(result.message);
        return;
      }
      setAdding(false);
      setAccountForm(emptyAccountForm);
      notify(`${result.account.fullName} can now sign in as ${formatRole(result.account.role)}.`);
      router.refresh();
    });
  }

  function saveDraft() {
    if (!draft) return;
    setDraftError("");
    startTransition(async () => {
      const result = await updateStaffAccount({ profileId: draft.profileId, role: draft.role, status: draft.status });
      if (!result.ok) {
        setDraftError(result.message);
        return;
      }
      notify(`${draft.fullName} is now ${formatRole(draft.role)} and ${draft.status === "active" ? "active" : "inactive"}.`);
      setDraft(null);
      router.refresh();
    });
  }

  function cancelDraft() {
    setDraft(null);
    setDraftError("");
  }

  function closeRemoval() {
    if (isPending) return;
    setRemovalTarget(null); setRemovalConfirmation(""); setRemovalError("");
  }

  function removeAccount() {
    if (!removalTarget || removalConfirmation.trim().toLowerCase() !== removalTarget.email.toLowerCase()) return;
    setRemovalError("");
    startTransition(async () => {
      const result = await removeInactiveStaffAccount({ profileId: removalTarget.id, confirmationEmail: removalConfirmation });
      if (!result.ok) { setRemovalError(result.message); return; }
      notify(result.action === "deleted" ? `${result.fullName}'s unused account was permanently deleted.` : `${result.fullName}'s account was archived because it has operational history.`);
      setRemovalTarget(null); setRemovalConfirmation(""); setRemovalError("");
      router.refresh();
    });
  }

  return <div className="grid gap-5">
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Staff Accounts</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">Add an employee sign-in and control what each person can do. Every change is recorded in the audit log.</p>
        </div>
        {canManage && !adding && !usersError && <Button type="button" onClick={startAdding}><Plus data-icon="inline-start" />Add employee</Button>}
      </div>

      {usersError && <div role="alert" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">{usersError}</div>}

      {canManage && adding && (
        <form className="mt-5 grid gap-4 border-t border-[var(--border)] pt-5" onSubmit={addAccount}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="field-label" htmlFor="staff-full-name">Full name</label><Input id="staff-full-name" value={accountForm.fullName} onChange={(event) => setAccountForm((current) => ({ ...current, fullName: event.target.value }))} required minLength={2} maxLength={120} autoComplete="off" /></div>
            <div><label className="field-label" htmlFor="staff-email">Email address</label><Input id="staff-email" type="email" value={accountForm.email} onChange={(event) => setAccountForm((current) => ({ ...current, email: event.target.value }))} required maxLength={320} autoComplete="off" /></div>
            <div><label className="field-label" htmlFor="staff-password">Starting password</label><Input id="staff-password" type="password" value={accountForm.password} onChange={(event) => setAccountForm((current) => ({ ...current, password: event.target.value }))} required minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="staff-password-help" /><p id="staff-password-help" className="mt-1.5 text-xs text-[var(--muted-foreground)]">Share this with the employee in person. They can sign in immediately.</p></div>
            <div><label className="field-label" htmlFor="staff-role">Role</label><select id="staff-role" className="select-field" value={accountForm.role} onChange={(event) => setAccountForm((current) => ({ ...current, role: event.target.value as AppRole }))}>{APP_ROLES.map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}</select></div>
          </div>
          {accountError && <Alert variant="destructive"><Warning aria-hidden="true" /><AlertTitle>Account not created</AlertTitle><AlertDescription>{accountError}</AlertDescription></Alert>}
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={isPending}>{isPending ? "Creating…" : "Create account"}</Button><Button type="button" variant="ghost" onClick={() => { setAdding(false); setAccountError(""); }}>Cancel</Button></div>
        </form>
      )}
    </section>

    <section className="panel overflow-hidden">
      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] p-4 sm:px-5"><Button type="button" size="sm" variant={accountMode === "current" ? "default" : "ghost"} onClick={() => setAccountMode("current")}>Current accounts</Button><Button type="button" size="sm" variant={accountMode === "archived" ? "default" : "ghost"} onClick={() => setAccountMode("archived")}><Archive data-icon="inline-start" />Archived accounts</Button></div>
      {visibleUsers.length > 0 ? <div className="overflow-x-auto">
        <table className="data-table min-w-[820px]">
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th className="text-right">Access</th></tr></thead>
          <tbody>
            {visibleUsers.map((user) => {
              const isSelf = user.id === currentUserId;
              const rowDraft = draft?.profileId === user.id ? draft : null;
              const draftRoleChanged = rowDraft ? rowDraft.role !== user.role : false;
              const draftStatusChanged = rowDraft ? rowDraft.status !== user.status : false;

              return <tr key={user.id}>
                <td>
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#24483a] text-xs font-bold text-white">{initials(user.fullName)}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-semibold">{user.fullName}{isSelf && <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-[var(--accent-strong)]">You</span>}</span>
                      <span className="block truncate text-xs font-normal text-[var(--muted-foreground)]">{user.email}</span>
                    </span>
                  </div>
                </td>
                <td>
                  {canManage && !isSelf && !user.archivedAt ? (
                    <select
                      className="select-field"
                      aria-label={`Role for ${user.fullName}`}
                      value={rowDraft && draftRoleChanged ? rowDraft.role : user.role}
                      disabled={isPending}
                      onChange={(event) => {
                        const role = event.target.value as AppRole;
                        setDraftError("");
                        setDraft({ profileId: user.id, fullName: user.fullName, role, status: user.status });
                      }}
                    >
                      {APP_ROLES.map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}
                    </select>
                  ) : formatRole(user.role)}
                </td>
                <td>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${user.archivedAt ? "bg-[var(--muted)] text-[var(--foreground)]" : user.status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-[#52605a]"}`}>{user.archivedAt ? "Archived" : user.status === "active" ? "Active" : "Inactive"}</span>
                </td>
                <td className="text-right">
                  {canManage && !isSelf && !user.archivedAt && (
                    <div className="flex flex-wrap justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={isPending}
                      onClick={() => {
                        setDraftError("");
                        setDraft({ profileId: user.id, fullName: user.fullName, role: user.role, status: user.status === "active" ? "inactive" : "active" });
                      }}
                    >
                      {user.status === "active" ? <><UserMinus data-icon="inline-start" />Deactivate</> : <><UserPlus data-icon="inline-start" />Reactivate</>}
                    </Button>
                    {user.status === "inactive" && !rowDraft && <Button type="button" variant="ghost" className="text-red-700" disabled={isPending} onClick={() => { setRemovalTarget(user); setRemovalConfirmation(""); setRemovalError(""); }}><Trash data-icon="inline-start" />Delete account</Button>}
                    </div>
                  )}
                  {user.archivedAt && <span className="text-xs text-[var(--muted-foreground)]">Preserved for historical records</span>}
                  {isSelf && <span className="text-xs text-[var(--muted-foreground)]">Your own account</span>}
                  {rowDraft && (draftRoleChanged || draftStatusChanged) && (
                    <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                      <span className="text-xs font-medium text-[var(--muted-foreground)]">Save changes?</span>
                      <Button type="button" disabled={isPending} onClick={saveDraft}>{isPending ? "Saving…" : "Save"}</Button>
                      <Button type="button" variant="ghost" disabled={isPending} onClick={cancelDraft}>Cancel</Button>
                    </div>
                  )}
                  {rowDraft && draftError && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{draftError}</p>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div> : <EmptyState title={usersError ? "Staff accounts unavailable" : accountMode === "archived" ? "No archived accounts" : "No current staff accounts"} text={usersError ?? (accountMode === "archived" ? "Accounts with operational history appear here after an administrator removes their access." : "Accounts appear here once an employee signs in for the first time, or after you add one.")} />}
    </section>
    <Dialog open={removalTarget !== null} onOpenChange={(open) => { if (!open) closeRemoval(); }}>
      {removalTarget && <DialogContent>
        <DialogHeader><DialogTitle>Delete {removalTarget.fullName}?</DialogTitle><DialogDescription>If this inactive account has no operational history, it will be permanently deleted. If it has sales, stock, return, or audit history, it will be archived and hidden from current accounts instead.</DialogDescription></DialogHeader>
        <div className="grid gap-3 py-2"><label className="field-label mb-0" htmlFor="staff-removal-confirmation">Enter {removalTarget.email} to confirm</label><Input id="staff-removal-confirmation" type="email" value={removalConfirmation} onChange={(event) => { setRemovalConfirmation(event.target.value); setRemovalError(""); }} autoComplete="off" />{removalError && <Alert variant="destructive"><Warning aria-hidden="true" /><AlertTitle>Account not removed</AlertTitle><AlertDescription>{removalError}</AlertDescription></Alert>}</div>
        <DialogFooter><Button type="button" variant="secondary" disabled={isPending} onClick={closeRemoval}>Cancel</Button><Button type="button" variant="destructive" disabled={isPending || removalConfirmation.trim().toLowerCase() !== removalTarget.email.toLowerCase()} onClick={removeAccount}>{isPending ? "Checking account…" : "Delete or archive account"}</Button></DialogFooter>
      </DialogContent>}
    </Dialog>
  </div>;
}
