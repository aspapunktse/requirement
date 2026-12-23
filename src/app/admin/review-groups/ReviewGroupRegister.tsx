"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { AdminDialog } from "@/app/admin/AdminDialog";
import { initials, StatFilter } from "@/app/admin/AdminParts";
import { Icon, Ring } from "@/components/HomeGraphics";
import { useSearchHotkey } from "@/components/JumpPalette";
import { ReviewGroupEditor, type ReviewGroupDetail } from "./ReviewGroupEditor";
import { ReviewGroupEmptyWarning } from "@/components/ReviewGroupEmptyWarning";
import { StatusChip } from "@/components/ui/StatusChip";
import { frameworkLabel } from "@/lib/framework-label";
import type { ReviewGroupRegisterData } from "./review-group-data";

type Filter = "all" | "need" | "tied" | "free";

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const isTied = (group: ReviewGroupDetail) => group.frameworks.length > 0;
const needsMembers = (group: ReviewGroupDetail) => isTied(group) && group.members.length === 0;
const byName = (a: ReviewGroupDetail, b: ReviewGroupDetail) => a.name.localeCompare(b.name);

/**
 * Admin -> Review Groups (design proposal A): a ring of how the non-base Frameworks are covered, stat cards that filter, and
 * a register with one editor dialog per group. `/admin/review-groups/[id]` renders the same register with that group open.
 */
export function ReviewGroupRegister({ data, initialOpenId = null }: { data: ReviewGroupRegisterData; initialOpenId?: string | null }) {
  const router = useRouter();
  const [groups, setGroups] = useState<ReviewGroupDetail[]>(data.groups);
  // Take the server's groups again whenever the loader has run again (`router.refresh`).
  const [loaded, setLoaded] = useState(data);
  if (loaded !== data) {
    setLoaded(data);
    setGroups(data.groups);
  }
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ id: string } | "new" | null>(initialOpenId ? { id: initialOpenId } : null);
  const [notice, setNotice] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useSearchHotkey(searchRef);

  const editing = open && open !== "new" ? (groups.find((group) => group.id === open.id) ?? null) : null;

  // Which group holds each Framework now, from the groups on screen.
  const holder = new Map(groups.flatMap((group) => group.frameworks.map((framework) => [framework.id, group] as const)));
  const frameworks = data.frameworks.map((framework) => ({ ...framework, reviewGroupId: holder.get(framework.id)?.id ?? null }));
  const staffed = frameworks.filter((framework) => (holder.get(framework.id)?.members.length ?? 0) > 0).length;
  const emptyHeld = frameworks.filter((framework) => holder.get(framework.id)?.members.length === 0).length;
  const unheld = frameworks.length - staffed - emptyHeld;

  const counts = { all: groups.length, need: groups.filter(needsMembers).length, tied: groups.filter(isTied).length };
  const needle = query.trim().toLowerCase();
  const listed = groups.filter(
    (group) =>
      (filter === "all" || (filter === "need" && needsMembers(group)) || (filter === "tied" && isTied(group)) || (filter === "free" && !isTied(group))) &&
      (!needle || `${group.name} ${group.description ?? ""} ${group.frameworks.map(frameworkLabel).join(" ")}`.toLowerCase().includes(needle)),
  );
  const toggle = (next: Filter) => setFilter((current) => (current === next ? "all" : next));

  function close() {
    setOpen(null);
    // A deep link's address would reopen the dialog on reload, so go to the register's own.
    if (initialOpenId) router.replace("/admin/review-groups", { scroll: false });
  }

  return (
    <div className="hc adm" data-page-id="ADMIN REVIEW GROUPS">
      <section className="hc-hero" aria-labelledby="rg-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Admin / Review Groups</span>
          </div>
          <h1 id="rg-title">Review Groups</h1>
          <p className="hc-lede">
            The people who review Systems on behalf of the Frameworks a group is tied to. A Framework has at most one group; a tied group with no members
            leaves its Review Step to an Admin.
          </p>
          <div className="actions">
            <button type="button" className="hc-btn primary" onClick={() => setOpen("new")}>
              New Review Group
            </button>
          </div>
        </div>
        <div className="hc-move">
          <Ring
            segments={
              frameworks.length === 0
                ? []
                : [
                    [staffed / frameworks.length, "var(--rg-success)"],
                    [emptyHeld / frameworks.length, "var(--rg-gold)"],
                  ]
            }
            size={84}
            stroke={10}
            center={`${staffed}/${frameworks.length}`}
            sub="covered"
            label={`${staffed} of ${plural(frameworks.length, "non-base Framework")} covered by a group with members`}
          />
          <ul>
            <li>
              <i style={{ background: "var(--rg-success)" }} />
              <b>{staffed}</b> Frameworks with a staffed group
            </li>
            <li>
              <i style={{ background: "var(--rg-gold)" }} />
              <b>{emptyHeld}</b> with an empty group
            </li>
            <li>
              <i style={{ background: "var(--hc-line-soft)" }} />
              <b>{unheld}</b> with no group
            </li>
          </ul>
        </div>
      </section>

      <section className="hc-stats" aria-label="Review Groups by state">
        <StatFilter label="All groups" value={counts.all} pressed={filter === "all"} onClick={() => setFilter("all")} />
        <StatFilter label="Need members" value={counts.need} warn={counts.need > 0} pressed={filter === "need"} onClick={() => toggle("need")} />
        <StatFilter label="Tied to a Framework" value={counts.tied} pressed={filter === "tied"} onClick={() => toggle("tied")} />
        <StatFilter label="Not tied (can be deleted)" value={counts.all - counts.tied} pressed={filter === "free"} onClick={() => toggle("free")} />
      </section>

      <section className="hc-card sy-reg" aria-labelledby="rg-reg-h">
        <div className="hc-card-h">
          <h2 id="rg-reg-h">Groups</h2>
          <p role="status">
            {listed.length} of {plural(groups.length, "group")}
          </p>
        </div>
        <div className="hc-tbar sy-toolbar">
          <label className="hc-search">
            <Icon name="search" size={15} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search groups and Frameworks"
              aria-label="Search Review Groups"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        <div aria-live="polite">{notice && <p className="banner">{notice}</p>}</div>
        <div className="sy-tablewrap">
          <table aria-label="Review Groups">
            <thead>
              <tr>
                <th>Group</th>
                <th>Members</th>
                <th>Tied Frameworks</th>
                <th>Systems in scope</th>
                <th>State</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listed.map((group) => (
                <tr
                  key={group.id}
                  className="row click"
                  onClick={(event) => {
                    if (!(event.target as HTMLElement).closest("a, button")) setOpen({ id: group.id });
                  }}
                >
                  <td>
                    <div className="nm">
                      <Link
                        href={`/admin/review-groups/${group.id}`}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                          event.preventDefault();
                          setOpen({ id: group.id });
                        }}
                      >
                        {group.name}
                      </Link>
                    </div>
                    {group.description ? <span className="sub">{group.description}</span> : <span className="sub nodesc">No description</span>}
                    {needsMembers(group) && <ReviewGroupEmptyWarning />}
                  </td>
                  <td>
                    <div className="avs">
                      {group.members.slice(0, 4).map((member) => (
                        <span key={member.id} className="av" title={member.name} aria-hidden="true">
                          {initials(member.name)}
                        </span>
                      ))}
                      <span className="t">{plural(group.members.length, "member")}</span>
                    </div>
                  </td>
                  <td>
                    {isTied(group) ? (
                      group.frameworks.map((framework) => (
                        <span key={framework.id} className="pill">
                          {frameworkLabel(framework)}
                        </span>
                      ))
                    ) : (
                      <span className="muted">Not tied to a Framework</span>
                    )}
                  </td>
                  <td>{data.systemsByGroup[group.id] ?? 0}</td>
                  <td>
                    {needsMembers(group) ? (
                      <StatusChip tone="warn">Needs members</StatusChip>
                    ) : isTied(group) ? (
                      <StatusChip tone="success">Covering</StatusChip>
                    ) : (
                      <StatusChip tone="neutral">Not tied</StatusChip>
                    )}
                  </td>
                  <td>
                    <div className="acts">
                      <button type="button" className="hc-btn sm" aria-label={`Edit ${group.name}`} onClick={() => setOpen({ id: group.id })}>
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {listed.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    {groups.length === 0 ? "No Review Groups yet." : "No Review Group matches the search and filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {open === "new" && (
        <AdminDialog labelledBy="rg-new-h" onClose={close}>
          <NewReviewGroupForm
            onCancel={close}
            onCreated={(group) => {
              setGroups((current) => [...current, group].sort(byName));
              setNotice(`Created ${group.name}.`);
              close();
              router.refresh();
            }}
          />
        </AdminDialog>
      )}

      {editing && (
        <AdminDialog labelledBy="rg-edit-h" onClose={close}>
          <ReviewGroupEditor
            key={editing.id}
            headingId="rg-edit-h"
            initialGroup={editing}
            users={data.users}
            frameworks={frameworks}
            systemsByFramework={data.systemsByFramework}
            onClose={close}
            onChange={(update) => {
              setGroups((current) => current.map((group) => (group.id === editing.id ? update(group) : group)));
              // The Systems-in-scope figures are counted on the server.
              router.refresh();
            }}
            onDeleted={() => {
              setGroups((current) => current.filter((group) => group.id !== editing.id));
              setNotice(`Deleted ${editing.name}.`);
              close();
              // From a deep link, closing already loads the register's own address.
              if (!initialOpenId) router.refresh();
            }}
          />
        </AdminDialog>
      )}
    </div>
  );
}

/** The New Review Group form. Sends POST /api/review-groups and hands the created group back. */
function NewReviewGroupForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (group: ReviewGroupDetail) => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/review-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description: description || undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "Failed to create the Review Group");
        return;
      }
      onCreated(body.reviewGroup as ReviewGroupDetail);
    } catch {
      setError("Failed to create the Review Group: the server could not be reached");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="in" onSubmit={submit}>
      <h2 id="rg-new-h">New Review Group</h2>
      <label className="field">
        Name
        <input className="inp" value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" required />
      </label>
      <label className="field">
        Description (optional)
        <textarea className="inp" value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      {error && (
        <p role="alert" className="ferr">
          {error}
        </p>
      )}
      <div className="foot">
        <button type="button" className="hc-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="hc-btn primary" disabled={saving}>
          {saving ? "Creating…" : "Create"}
        </button>
      </div>
    </form>
  );
}
