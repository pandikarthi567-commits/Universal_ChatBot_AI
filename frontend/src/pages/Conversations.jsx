import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Clock3, Layers, MessageSquare, MoreVertical, RefreshCw } from "lucide-react";
import { apiRequest } from "../api/httpClient";

const selectStyle = "min-h-11 w-full rounded-full border border-indigo-300/40 bg-charcoal-900 py-2 pl-9 pr-4 text-sm font-semibold text-ink shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 sm:w-auto";
const iconTones = ["bg-violet-200 text-violet-800", "bg-teal-100 text-teal-800", "bg-sky-200 text-sky-800", "bg-orange-100 text-orange-800"];

export default function Conversations({ query, personal = false }) {
  const historyPath=personal?"/api/auth/my-chat-history":"/api/auth/global-chat-history";
  const [projects, setProjects] = useState(null);
  const [project, setProject] = useState("");
  const [days, setDays] = useState("");
  const [pagination, setPagination] = useState({ key: "", page: 1 });
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const filterKey = JSON.stringify([project, days, query]);
  const page = pagination.key === filterKey ? pagination.page : 1;
  const requestKey = JSON.stringify([filterKey, page, revision]);
  const current = result?.key === requestKey ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`${historyPath}/projects`, { signal: controller.signal, silent: true })
      .then(({ data }) => { if (!controller.signal.aborted) setProjects(data); })
      .catch(() => { if (!controller.signal.aborted) setProjects(false); });
    return () => controller.abort();
  }, [revision,historyPath]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (project) params.set("projectId", project);
    if (days) params.set("days", days);
    if (query) params.set("q", query);
    const timer = window.setTimeout(() => {
      apiRequest(`${historyPath}?${params}`, { signal: controller.signal, silent: true })
        .then(({ data }) => { if (!controller.signal.aborted) setResult({ key: requestKey, data }); })
        .catch(error => { if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message }); });
    }, query ? 220 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [days, page, project, query, requestKey, historyPath]);

  const history = current?.data;
  const pageCount = Math.min(10000, Math.max(1, Math.ceil((history?.total ?? 0) / 50)));
  function changePage(next) {
    setPagination({ key: filterKey, page: next });
  }

  return <main className="control-content space-y-5">
    <header className="relative isolate flex min-h-36 items-center gap-4 overflow-hidden rounded-2xl border border-violet-400/60 bg-gradient-to-r from-indigo-950 via-blue-900 to-violet-900 p-5 text-white shadow-lg sm:gap-7 sm:px-8">
      <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[37%] object-cover object-center [mask-image:linear-gradient(to_right,transparent,#000_35%)] md:block"/>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-300 to-indigo-600 shadow-lg sm:size-16"><MessageSquare className="size-6 sm:size-8" aria-hidden="true"/></span>
      <div className="min-w-0 md:max-w-[56%]">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Conversations</h1>
        <p className="mt-1 text-sm text-indigo-100 sm:text-base">Track and review user interactions across your projects.</p>
      </div>
    </header>
    <section aria-labelledby="conversation-history-title" className="overflow-hidden rounded-[1.4rem] border border-white/70 bg-charcoal-900/60 shadow-[0_10px_28px_rgba(40,52,127,0.13)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-300/30 bg-indigo-400/10 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <Clock3 className="size-8 shrink-0 text-violet-600" aria-hidden="true"/>
          <div><h2 id="conversation-history-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">{personal?"My Chat History":"Global Chat History"}</h2><p className="text-sm text-steel-400">{personal?"Your saved conversations across applications.":"All conversations across your projects and users."}</p></div>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[440px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap">
          <label className="relative min-w-0">
            <Layers size={17} className="pointer-events-none absolute left-3 top-3.5" aria-hidden="true"/>
            <select aria-label="Filter by project" className={`${selectStyle} max-w-full sm:max-w-56`} value={project} onChange={event=>{setProject(event.target.value);setPagination({key:"",page:1});}}>
              <option value="">All Projects</option>
              {Array.isArray(projects) && projects.map(item=><option key={item.id} value={item.id}>{item.name || `Project ${item.id}`}</option>)}
              {project && (!Array.isArray(projects) || !projects.some(item=>String(item.id)===project)) && <option value={project}>Project {project}</option>}
            </select>
          </label>
          <label className="relative min-w-0">
            <CalendarDays size={17} className="pointer-events-none absolute left-3 top-3.5" aria-hidden="true"/>
            <select aria-label="Filter by date range" className={selectStyle} value={days} onChange={event=>{setDays(event.target.value);setPagination({key:"",page:1});}}>
              <option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option><option value="">All Time</option>
            </select>
          </label>
          <button type="button" onClick={()=>{changePage(1);setRevision(value=>value+1);}} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-violet-500 to-indigo-700 px-5 text-sm font-bold text-white shadow-md min-[440px]:col-span-2"><RefreshCw size={17}/> Refresh</button>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5" aria-busy={!current}>
        {projects===false && <p role="status" className="text-sm text-steel-400">Project filters unavailable. You can still search by project name.</p>}
        {!current && <p role="status" className="py-4 text-sm text-steel-400">Loading conversations…</p>}
        {current?.error && <p role="alert" className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{current.error}</p>}
        {history?.messages.length===0 && <div className="rounded-xl border border-indigo-200/60 p-4 text-sm">
          <p>No conversations match these filters.</p>
          {days && <button type="button" className="mt-2 font-bold text-ink underline underline-offset-4" onClick={()=>{setDays("");setPagination({key:"",page:1});}}>Show all dates</button>}
        </div>}
        {history?.messages.map((message,index)=><ConversationRow key={message.id ?? index} message={message} index={index}/>)}
        {history && (pageCount>1 || page>1) && <nav aria-label="Conversation pages" className="flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
          <button className="studio-secondary" type="button" disabled={page===1} onClick={()=>changePage(page-1)}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button className="studio-secondary" type="button" disabled={page>=pageCount} onClick={()=>changePage(page+1)}>Next</button>
        </nav>}
      </div>
    </section>
  </main>;
}

function ConversationRow({ message, index }) {
  return <article className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-2xl border border-indigo-300/35 bg-charcoal-900/80 p-3 shadow-sm first:border-violet-400/70 first:bg-violet-500/10 sm:items-center sm:gap-x-4 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
    <span className={`row-span-2 grid size-10 shrink-0 place-items-center rounded-xl sm:size-12 lg:row-span-1 ${iconTones[index%iconTones.length]}`}><MessageSquare size={21} aria-hidden="true"/></span>
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-1.5 break-words text-xs font-medium text-steel-400 sm:text-sm">
        <span>User {message.user_id??"Unknown"}</span><ArrowRight size={12} aria-hidden="true"/>
        <span className="min-w-0 break-words">{message.project_name || `Project ${message.project_id}`}</span><ArrowRight size={12} aria-hidden="true"/><span>{message.role}</span>
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium sm:text-base">{message.content}</p>
    </div>
    <time dateTime={message.created_at} className="col-start-2 row-start-2 inline-flex items-center gap-1.5 text-xs text-steel-400 lg:col-start-auto lg:row-start-auto"><Clock3 size={14} aria-hidden="true"/>{new Date(message.created_at).toLocaleString()}</time>
    <details className="col-start-3 row-start-1 lg:col-start-auto">
      <summary aria-label="Message details" className="grid size-8 cursor-pointer list-none place-items-center rounded-lg text-steel-400 hover:bg-indigo-400/15 [&::-webkit-details-marker]:hidden"><MoreVertical size={18}/></summary>
      <dl className="text-right text-xs text-steel-400"><dt>Status</dt><dd className="font-semibold text-ink">{message.status || "Unknown"}</dd><dt className="mt-1">Message ID</dt><dd>{message.id ?? "Unknown"}</dd></dl>
    </details>
  </article>;
}
