import { useWorkspaceRefresh } from "../context/WorkspaceRefresh";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ClipboardCheck, Database, FileText } from "lucide-react";
import { apiRequest } from "../api/httpClient";
import { useConfirmation } from "../components/ConfirmationDialog";

const field = "min-h-10 w-full rounded-xl border border-indigo-300/60 bg-charcoal-900 px-3 py-2 text-sm";

export function applicationStatus(project) {
  if (project.approval_status === "pending") return "Pending approval";
  if (project.approval_status === "rejected") return "Rejected";
  return project.is_active ? "Approved" : "Inactive";
}

export function ApplicationStatusBadge({ project }) {
  const reducedMotion = useReducedMotion();
  const status = applicationStatus(project);
  const tone = {
    Approved: "bg-emerald-100 text-emerald-900",
    Rejected: "bg-rose-100 text-rose-900",
    "Pending approval": "bg-amber-100 text-amber-900",
    Inactive: "bg-slate-200 text-slate-700",
  }[status];
  return <motion.span key={status}
    initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: reducedMotion ? 0 : 0.18 }}
    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{status}</motion.span>;
}

const integrationLabels = {
  MODE_A_KNOWLEDGE: "Project knowledge",
  MODE_B_DIRECT_API: "Direct API",
  MODE_C_EXTERNAL: "External integration",
};

function formatDate(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Not recorded";
}

function DetailSection({ title, icon: Icon, children }) {
  return <section className="min-w-0 space-y-3 rounded-xl border border-indigo-300/30 bg-charcoal-900/50 p-3">
    <h4 className="flex items-center gap-2 text-sm font-bold"><Icon size={17} aria-hidden="true" />{title}</h4>
    {children}
  </section>;
}

function DetailFields({ items }) {
  return <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
    {items.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-steel-400">{label}</dt>
      <dd className="break-words font-semibold">{value}</dd>
    </div>)}
  </dl>;
}

function ApplicationDetails({ project }) {
  const database = project.database;
  return <div className="grid gap-3 lg:grid-cols-3">
    <DetailSection title="Application details" icon={FileText}>
      {project.description && <p className="break-words text-sm">{project.description}</p>}
      <DetailFields items={[
        ["Application code", project.project_code],
        ["Registration", formatDate(project.created_at)],
        ["Integration", integrationLabels[project.integration_mode] || "Not recorded"],
        ["API resources", project.api_resources ?? "Not recorded"],
      ]} />
    </DetailSection>
    <DetailSection title="Database details" icon={Database}>
      <DetailFields items={[
        ["Database access", database ? database.enabled ? "Enabled" : "Disabled" : "Not recorded"],
        ...(database?.enabled ? [
          ["Database type", database.type?.toUpperCase() || "Not recorded"],
          ...(database.name ? [["Database name", database.name]] : []),
          ["Database resources", database.resources],
        ] : []),
      ]} />
    </DetailSection>
    <DetailSection title="Review details" icon={ClipboardCheck}>
      <DetailFields items={[
        ["Decision", ({ approved: "Approved", rejected: "Rejected", pending: "Pending" })[project.approval_status] || "Not recorded"],
        ["Reviewed", formatDate(project.reviewed_at)],
        ["Last updated", formatDate(project.updated_at)],
        ["Analysis", project.analysis_status?.replaceAll("_", " ") || "Not recorded"],
        ...(project.reviewer_name ? [["Reviewed by", project.reviewer_name]] : []),
      ]} />
      <div><p className="text-xs text-steel-400">Review note</p><p className="whitespace-pre-wrap break-words text-sm">{project.review_note || "No review note provided."}</p></div>
    </DetailSection>
  </div>;
}

function ApplicationStatusCard({ project, initiallyExpanded, onOpenChat }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const detailId = useId();
  const reducedMotion = useReducedMotion();
  const status = applicationStatus(project);
  const accent = {
    Approved: "border-l-emerald-500",
    Rejected: "border-l-rose-500",
    "Pending approval": "border-l-amber-500",
    Inactive: "border-l-slate-400",
  }[status];
  const transition = { duration: reducedMotion ? 0 : 0.22 };

  return <motion.article
    className={`overflow-hidden rounded-2xl border border-indigo-300/40 border-l-4 bg-charcoal-900/40 ${accent}`}
    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={transition}
  >
    <header className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h3 className="break-words font-bold">{project.name}</h3>
        <p className="text-sm text-steel-400">{project.project_code} · {project.owned ? "Owned by you" : "Assigned to you"}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ApplicationStatusBadge project={project} />
        {status === "Approved" && <button type="button" className="studio-primary" onClick={() => onOpenChat(project.id)}>Open chat</button>}
        <button type="button" className="studio-secondary" aria-expanded={expanded} aria-controls={detailId} onClick={() => setExpanded(value => !value)}>
          {expanded ? "Hide details" : "View details"}
          <motion.span animate={{ rotate: expanded ? 180 : 0 }} transition={transition}><ChevronDown size={16} aria-hidden="true" /></motion.span>
        </button>
      </div>
    </header>
    <div id={detailId}>
      <AnimatePresence initial={false}>
        {expanded && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }} transition={transition} className="overflow-hidden">
          <div className="border-t border-indigo-300/30 p-4"><ApplicationDetails project={project} /></div>
        </motion.div>}
      </AnimatePresence>
    </div>
  </motion.article>;
}

export function ApplicationStatusPage({ onOpenChat }) {
  const { revision: pageRevision } = useWorkspaceRefresh();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    apiRequest("/api/projects/application-status", { signal: request.signal })
      .then(({ data }) => {
        if (!request.signal.aborted) {
          setProjects(data);
          setError("");
        }
      })
      .catch(failure => { if (!request.signal.aborted) setError(failure.message); });
    return () => request.abort();
  }, [pageRevision]);

  return <main className="control-content">
    <section className="control-panel space-y-4">
      <h2 className="text-xl font-extrabold">Application Status</h2>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {!projects && !error && <p role="status">Loading applications…</p>}
      {projects?.length === 0 && <p>No applications created or assigned yet.</p>}
      <div className="grid gap-4">
        {projects?.map((project, index) => <ApplicationStatusCard key={project.id} project={project} initiallyExpanded={index === 0} onOpenChat={onOpenChat} />)}
      </div>
    </section>
  </main>;
}

export function ApplicationApprovals() {
  const { revision: pageRevision } = useWorkspaceRefresh();
  const [projects, setProjects] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    apiRequest("/api/projects/approvals", { signal: request.signal })
      .then(({ data }) => { if (!request.signal.aborted) { setProjects(data); setError(""); } })
      .catch(failure => { if (!request.signal.aborted) setError(failure.message); });
    return () => request.abort();
  }, [revision, pageRevision]);

  const project = projects?.find(item => item.id === selected) ?? projects?.find(item => item.approval_status === "pending") ?? projects?.[0];
  return <main className="control-content space-y-4">
    <section className="control-panel space-y-3">
      <h2 className="text-xl font-extrabold">Application Approvals</h2>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {!projects && !error && <p role="status">Loading applications…</p>}
      {projects?.length === 0 && <p>No applications to review.</p>}
      {project && <label className="block space-y-1 text-sm font-semibold">
        Application
        <select className={field} value={project.id} onChange={event => setSelected(Number(event.target.value))}>
          {projects.map(item => <option key={item.id} value={item.id}>{item.name} ({item.project_code}) · {applicationStatus(item)}</option>)}
        </select>
      </label>}
    </section>
    {project && <ApplicationReview key={project.id} project={project} onReviewed={() => {
      setSelected(project.id);
      setRevision(value => value + 1);
    }} />}
  </main>;
}

function accountName(user) {
  return user.full_name && user.full_name !== user.username ? `${user.full_name} (@${user.username})` : user.username;
}

function ApplicationReview({ project, onReviewed }) {
  const { revision: pageRevision } = useWorkspaceRefresh();
  const confirm = useConfirmation();
  const reducedMotion = useReducedMotion();
  const [note, setNote] = useState(project.review_note || "");
  const noteField = useRef(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState(null);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [permissions, setPermissions] = useState({ can_edit: false, can_delete: false });
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [accountError, setAccountError] = useState("");
  const url = `/api/projects/${project.id}`;
  const canAssign = applicationStatus(project) === "Approved";

  useEffect(() => {
    const request = new AbortController();
    setAccountError("");
    apiRequest(`${url}/assigned-users?search=${encodeURIComponent(query)}`, { signal: request.signal })
      .then(({ data }) => {
        if (request.signal.aborted) return;
        setAccounts(data);
        setSelectedUsers(users => users.filter(id => data.candidates.some(candidate => candidate.id === id)));
      })
      .catch(failure => { if (!request.signal.aborted) setAccountError(failure.message); });
    return () => request.abort();
  }, [url, query, revision, pageRevision]);

  async function save(path, options, success) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(`${url}${path}`, options);
      setMessage(success);
      if (path === "/approval") onReviewed();
      else setRevision(value => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function review(status) {
    const reason = note.trim();
    if (status === "rejected" && !reason) {
      setMessage("");
      setError("Enter a reason for rejecting this application.");
      noteField.current?.focus();
      return;
    }
    save("/approval", { method: "PATCH", body: { status, note: reason } }, status === "approved" ? "Application approved." : "Application rejected.");
  }

  async function assign(event) {
    event.preventDefault();
    if (!selectedUsers.length) return;
    const replacing = accounts.candidates.filter(user => selectedUsers.includes(user.id) && user.project_id != null);
    if (replacing.length && !await confirm({
      title: "Replace existing assignments?",
      message: `Assign “${project.name}” to ${replacing.map(accountName).join(", ")} in place of their current applications.`,
      action: "Replace assignments",
    })) return;
    save("/assign-user", { method: "POST", body: { user_ids: selectedUsers, ...permissions } }, "Application assignments saved.");
  }

  return <motion.section className="control-panel space-y-5" aria-label="Application approval and assignment"
    initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3"><h3 className="text-lg font-bold">{project.name}</h3><ApplicationStatusBadge project={project} /></div>
      <p className="text-sm text-steel-400">Owner: {project.owner_name || project.created_by || "Unassigned"}</p>
    </div>
    <ApplicationDetails project={project} />
    <label className="block space-y-1 text-sm font-semibold">Review note <span className="font-normal text-steel-400">(required when rejecting, visible to the user)</span>
      <textarea ref={noteField} className={field} rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
    </label>
    <div className="flex flex-wrap gap-2">
      <button className="studio-primary" type="button" disabled={busy} onClick={() => review("approved")}>{project.approval_status === "rejected" ? "Reapprove application" : "Approve application"}</button>
      <button className="studio-secondary" type="button" disabled={busy} onClick={() => review("rejected")}>Reject application</button>
    </div>
    <div className="space-y-3 border-t border-indigo-300/30 pt-4">
      <h4 className="font-bold">Assigned users</h4>
      {accountError && <p role="alert" className="text-rose-700">{accountError}</p>}
      {!accounts && !accountError && <p role="status">Loading users…</p>}
      {accounts?.assigned.length === 0 && <p className="text-sm text-steel-400">No users assigned.</p>}
      {accounts?.assigned.map(user => <AssignedUser key={user.id} user={user} busy={busy}
        onSave={body => save(`/assigned-users/${user.id}`, { method: "PATCH", body }, "Permissions updated.")}
        onRemove={() => save(`/assigned-users/${user.id}`, { method: "DELETE" }, "Assignment removed.")} />)}
      {canAssign ? <>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const term = search.trim();
          if (term !== query) {
            setAccounts(null);
            setSelectedUsers([]);
            setQuery(term);
          }
        }}>
          <label className="flex-1 text-sm font-semibold">Find a workspace user
            <input className={field} type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, username, or email" />
          </label>
          <button className="studio-secondary" type="submit">Search</button>
        </form>
        {accounts && <form className="space-y-3" onSubmit={assign}>
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-sm font-semibold">Users to assign</legend>
            <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-indigo-300/40 p-3">
              {!accounts.candidates.length && <p className="text-sm text-steel-400">No matching workspace users.</p>}
              {accounts.candidates.map(user => <label key={user.id} className="flex items-center gap-2 break-all text-sm">
                <input type="checkbox" checked={selectedUsers.includes(user.id)} onChange={event => {
                  const checked = event.target.checked;
                  setSelectedUsers(current => checked ? [...current, user.id] : current.filter(id => id !== user.id));
                }} />
                {accountName(user)} · {user.email}
              </label>)}
            </div>
            <PermissionOptions permissions={permissions} onChange={setPermissions} />
          </fieldset>
          <button className="studio-primary" type="submit" disabled={busy || !selectedUsers.length}>Assign selected users ({selectedUsers.length})</button>
        </form>}
      </> : <p className="text-sm text-steel-400">An application must be approved and active before you can assign users.</p>}
    </div>
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {message && <p role="status">{message}</p>}
  </motion.section>;
}

function PermissionOptions({ permissions, onChange }) {
  return <div className="flex flex-wrap gap-4 text-sm">
    {Object.entries({ can_edit: "Can edit application", can_delete: "Can delete application" }).map(([key, label]) => (
      <label key={key} className="flex items-center gap-2">
        <input type="checkbox" checked={permissions[key]} onChange={event => onChange({ ...permissions, [key]: event.target.checked })} />
        {label}
      </label>
    ))}
  </div>;
}

function AssignedUser({ user, busy, onSave, onRemove }) {
  const current = user.project_permissions?.project_id === user.project_id ? user.project_permissions : null;
  const [permissions, setPermissions] = useState({ can_edit: current?.edit === true, can_delete: current?.delete === true });
  return <form className="space-y-2 rounded-xl border border-indigo-300/35 p-3" onSubmit={event => {
    event.preventDefault();
    onSave(permissions);
  }}>
    <p className="break-all text-sm font-semibold">{accountName(user)} <span className="font-normal text-steel-400">· {user.email}</span></p>
    <fieldset disabled={busy}><PermissionOptions permissions={permissions} onChange={setPermissions} /></fieldset>
    <div className="flex flex-wrap gap-2">
      <button className="studio-secondary" type="submit" disabled={busy}>Save permissions</button>
      <button className="studio-secondary" type="button" disabled={busy} onClick={onRemove}>Remove assignment</button>
    </div>
  </form>;
}
