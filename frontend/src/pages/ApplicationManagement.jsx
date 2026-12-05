import { useWorkspaceRefresh } from "../context/WorkspaceRefresh";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Database, FileText, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { apiRequest } from "../api/httpClient";
import { deleteProject, updateProject } from "../api/projectsApi";
import ProjectModal from "../components/ProjectModal";
import { useConfirmation } from "../components/ConfirmationDialog";
import { ApplicationStatusBadge } from "./ApplicationAccess";

export default function ApplicationManagement({ admin }) {
  const { revision: pageRevision } = useWorkspaceRefresh();
  const confirm = useConfirmation();
  const [projects, setProjects] = useState(null);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const reducedMotion = useReducedMotion();
  const projectId = projects?.some(project => project.id === selected) ? selected : projects?.[0]?.id;
  const current = detail?.id === projectId ? detail : null;

  useEffect(() => {
    const request = new AbortController();
    apiRequest("/api/projects/management", { signal: request.signal })
      .then(({ data }) => { if (!request.signal.aborted) setProjects(data); })
      .catch(failure => { if (!request.signal.aborted) setError(failure.message); });
    return () => request.abort();
  }, [revision, pageRevision]);

  useEffect(() => {
    if (!projectId) return;
    const request = new AbortController();
    apiRequest(`/api/projects/${projectId}/registration`, { signal: request.signal })
      .then(({ data }) => {
        if (!request.signal.aborted) {
          setDetail(data);
          setError("");
        }
      })
      .catch(failure => { if (!request.signal.aborted) setError(failure.message); });
    return () => request.abort();
  }, [projectId, revision, pageRevision]);

  async function remove() {
    if (!await confirm({
      title: "Delete application?",
      message: `“${current.name}” and its chatbot configuration and user assignments will be permanently removed.`,
      action: "Delete application",
      destructive: true,
    })) return;
    setDeleting(true);
    setError("");
    setMessage("");
    try {
      await deleteProject(current.id);
      setProjects(items => items.filter(project => project.id !== current.id));
      setDetail(null);
      setMessage("Application deleted.");
      setRevision(value => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setDeleting(false);
    }
  }

  return <main className="control-content space-y-4">
    <section className="control-panel space-y-4">
      <h2 className="text-xl font-extrabold">{admin ? "Manage Applications" : "Application Details"}</h2>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!projects && !error && <p role="status">Loading applications…</p>}
      {projects?.length === 0 && <p className="text-sm text-steel-400">{admin ? "No applications registered." : "You have no applications to manage."}</p>}
      {projectId && <label className="block max-w-lg space-y-1 text-sm font-semibold">
        <span>Application</span>
        <select className="block min-h-10 w-full rounded-xl border border-indigo-300/60 bg-charcoal-900 px-3"
          value={projectId} disabled={deleting || editing} onChange={event => {
            setSelected(Number(event.target.value));
            setError("");
            setMessage("");
          }}>
          {projects.map(project => <option key={project.id} value={project.id}>{project.name} ({project.project_code})</option>)}
        </select>
      </label>}
    </section>
    {projectId && !current && !error && <p className="control-panel" role="status">Loading application details…</p>}
    {current && <motion.section key={current.id} className="control-panel space-y-5" aria-label="Registered application details"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-xl font-bold">{current.name}</h3><ApplicationStatusBadge project={current} /></div>
          {current.description && <p className="whitespace-pre-wrap break-words text-sm text-steel-400">{current.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {current.can_edit && <button type="button" className="studio-primary" disabled={deleting} onClick={() => { setError(""); setMessage(""); setEditing(true); }}><Pencil size={16} /> Edit application</button>}
          {current.can_delete && <button type="button" className="studio-secondary text-rose-700" disabled={deleting} onClick={remove}><Trash2 size={16} /> {deleting ? "Deleting…" : "Delete application"}</button>}
        </div>
      </header>
      <div className="grid gap-3 lg:grid-cols-3">
        <Details title="Registration" icon={FileText} rows={[
          ["Application code", current.project_code], ["Development type", current.development_type], ["Target platform", current.target_platform],
          ["Base URL", current.base_url], ["Endpoint path", current.health_path], ["Active", current.is_active ? "Yes" : "No"],
          ["Registered by", current.created_by], ["Registered on", dateLabel(current.created_at)], ["Updated", dateLabel(current.updated_at)],
        ]} />
        <Details title="Project credentials" icon={ShieldCheck} rows={[
          ["Authentication", current.auth_type?.replaceAll("_", " ")],
          ["Bearer token", current.auth_config?.has_token ? "Configured" : "Missing"],
          ["API key", current.auth_config?.has_api_key ? "Configured" : "Missing"],
          ["API key header", current.auth_config?.has_api_key ? current.auth_config.header_name || "X-API-Key" : null],
        ]} />
        <Details title="Database configuration" icon={Database} rows={[
          ["Direct access", current.db_access_enabled ? "Enabled" : "Disabled"],
          ["Database type", current.db_config?.db_type?.toUpperCase()], ["Database or schema name", current.db_config?.db_name],
          ["Connection", current.db_config?.has_connection ? "Configured" : "Missing"],
        ]} />
      </div>
      <section className="rounded-xl border border-indigo-300/30 p-4">
        <h4 className="mb-2 text-sm font-bold">Approved database resources</h4>
        {current.metadata.universal.resources.length ? <pre className="overflow-x-auto rounded-lg bg-charcoal-900/60 p-3 text-xs">{JSON.stringify(current.metadata.universal.resources, null, 2)}</pre> : <p className="text-sm text-steel-400">No database resources configured.</p>}
      </section>
      <Details title="Review and analysis" icon={ShieldCheck} rows={[
        ["Review decision", current.approval_status], ["Reviewed on", dateLabel(current.reviewed_at)],
        ["Analysis status", current.analysis_status], ["Review note", current.review_note],
      ]} />
    </motion.section>}
    {editing && current && <ProjectModal open initialProject={current} onClose={() => setEditing(false)} onSubmit={async payload => {
      await updateProject(current.id, payload);
      setMessage("Application updated.");
      setRevision(value => value + 1);
    }} />}
  </main>;
}

function dateLabel(value) {
  return value ? new Date(value).toLocaleString() : null;
}

function Details({ title, icon: Icon, rows }) {
  return <section className="min-w-0 rounded-xl border border-indigo-300/30 p-4">
    <h4 className="mb-3 flex items-center gap-2 text-sm font-bold"><Icon size={17} aria-hidden="true" /> {title}</h4>
    <dl className="space-y-2 text-sm">
      {rows.map(([label, value]) => <div key={label}>
        <dt className="text-xs text-steel-400">{label}</dt>
        <dd className="whitespace-pre-wrap break-words font-semibold">{value || "Not set"}</dd>
      </div>)}
    </dl>
  </section>;
}
