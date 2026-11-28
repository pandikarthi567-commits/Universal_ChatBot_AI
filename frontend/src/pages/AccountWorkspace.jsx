import DeleteConfirmation from "../components/DeleteConfirmation";
import CommandDashboard from "../components/CommandDashboard";
import DashboardIntelligence from "../components/DashboardIntelligence";
import WorkspaceSettings from "./WorkspaceSettings";
import {useEffect,useState} from "react";
import {FolderKanban,UserCircle,ArrowRight,BarChart3,CalendarDays,Layers,MessageCircle,MessageCircleQuestion,Settings,Trash2,UserPlus} from "lucide-react";
import {apiRequest} from "../api/httpClient";
import {useAuth} from "../context/AuthContext";
import {deleteProject,listChatProjects} from "../api/projectsApi";

export default function AccountWorkspace({view,onOpenChecker,onNavigate}) {
  const {auth}=useAuth();
  const [profile,setProfile]=useState(null),[projects,setProjects]=useState([]),[overview,setOverview]=useState(null),[error,setError]=useState(""),[revision,refresh]=useState(0),[page,setPage]=useState(1);
  const global=auth?.role==="super_admin";

  useEffect(()=>{
    let alive=true;
    setError("");
    Promise.all([
      apiRequest('/api/auth/me'),
      listChatProjects(),
      global ? apiRequest(`/api/auth/system-overview?page=${page}`) : Promise.resolve(null)
    ]).then(([p,a,o])=>{
      if(alive){
        setProfile(p.data);
        setProjects(a.data);
        setOverview(o?.data||null);
      }
    }).catch(e=>{ if(alive) setError(e.message); });
    return ()=>{alive=false;};
  },[global,revision,page,auth?.role,auth?.project_id]);

  useEffect(()=>{
    if (!global || view!=="projects") return;
    const reload=()=>refresh(value=>value+1);
    window.addEventListener("approvals:open",reload);
    return ()=>window.removeEventListener("approvals:open",reload);
  },[global,view]);

  async function saveAccess(id,role,project_id){
    try{
      await apiRequest(`/api/auth/users/${id}/access`,{method:"PATCH",body:{role,project_id}});
      refresh(x=>x+1);
    }catch(e){ setError(e.message); }
  }

  async function removeUser(id){
    setError("");
    try {
      await apiRequest(`/api/auth/users/${id}`,{method:"DELETE"});
      const remaining=Math.max(0,overview.counts.Users-1);
      setOverview(current=>({...current,users:current.users.filter(user=>user.id!==id),counts:{...current.counts,Users:remaining}}));
      setPage(current=>Math.min(current,Math.max(1,Math.ceil(remaining/200))));
      refresh(value=>value+1);
    } catch(error) {
      throw new Error(error.message || "Could not delete user.");
    }
  }

  return <main className={view==="users" ? "control-content control-dashboard-content" : "control-content space-y-6"}>
    {error && <p role="alert" className="rounded-xl bg-red-100 p-4 text-red-800">{error}</p>}
    {view==="profile" && <WorkspaceSettings profile={profile} auth={auth} overview={overview} projects={projects} onSaveProfile={async fields=>{
        const {data}=await apiRequest("/api/auth/me",{method:"PATCH",body:fields});
        setProfile(data);
        return data;
      }}
      page={page} onPageChange={setPage} onSaveAccess={saveAccess} onDeleteUser={removeUser} loading={!overview && !error}/>}
    {global && view!=="profile" && !overview && !error && <p role="status" className="control-panel">Loading workspace…</p>}
    {global && overview ? <>
      {view==="users" && <CommandDashboard overview={overview} revision={revision} refresh={()=>refresh(x=>x+1)} onNavigate={onNavigate}/>}

      {view==="analytics" && <DashboardIntelligence overview={overview} revision={revision} onNavigate={onNavigate}/>}

      {view==="projects" && <ProjectUsage overview={overview} refresh={()=>refresh(x=>x+1)} setError={setError} onDeleted={id=>{
        setOverview(current=>({...current,projects:current.projects.filter(project=>project.id!==id)}));
        window.dispatchEvent(new Event("approvals:changed"));
        refresh(value=>value+1);
      }}/>}

    </> : view==="projects" && <section><h2 className="mb-3 text-xl font-bold">Assigned applications</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{projects.map(p=><article key={p.id} className="rounded-2xl border border-charcoal-750 bg-charcoal-900 p-5"><FolderKanban size={25}/><h3 className="mt-3 font-bold">{p.name}</h3><p className="text-xs text-steel-400">{p.project_code}</p><button className="studio-secondary mt-4" onClick={()=>onOpenChecker(p.id)}>Open Chat Studio <ArrowRight size={15}/></button></article>)}</div>{profile&&!projects.length&&<p className="rounded-xl border border-charcoal-750 p-5">No applications assigned yet. Contact your Super Admin.</p>}</section>}
  </main>;
}

const projectAction="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-indigo-300/60 bg-charcoal-900 px-4 py-2 text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-indigo-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500";

function ProjectUsage({overview,refresh,setError,onDeleted}) {
  const [selected,setSelected]=useState(null);
  const [panel,setPanel]=useState("details");
  const [saving,setSaving]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const [deleteOpen,setDeleteOpen]=useState(false);
  const project=overview.projects.find(item=>String(item.id)===selected) || overview.projects[0];
  const usage=overview.usage?.find(item=>item._id===project?.id);
  const lastChat=usage?.last_activity ? new Date(usage.last_activity).toLocaleString() : "None recorded";

  async function assignOwner(event){
    event.preventDefault();
    if(saving || deleting) return;
    const ownerId=Number(new FormData(event.currentTarget).get("owner"));
    if(!Number.isSafeInteger(ownerId) || ownerId<1) return;
    if(!window.confirm("Transfer project ownership and configuration access?")) return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/auth/projects/${project.id}/owner`,{method:"PATCH",body:{owner_user_id:ownerId}});
      setPanel("details");
      refresh();
    } catch(error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeProject(){
    if(saving || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteProject(project.id);
      setSelected(null);
      setPanel("details");
      onDeleted(project.id);
    } finally {
      setDeleting(false);
    }
  }

  const pending=overview.projects.filter(item=>item.approval_status==="pending");

  async function approve(item){
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/auth/projects/${item.id}/approve`,{method:"PATCH"});
      window.dispatchEvent(new Event("approvals:changed"));
      refresh();
    } catch(error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const metrics=[
    {label:"Questions",value:usage?.questions||0,Icon:MessageCircleQuestion,tone:"bg-violet-500/10 text-violet-600"},
    {label:"Messages",value:usage?.messages||0,Icon:MessageCircle,tone:"bg-teal-500/10 text-teal-600"},
    {label:"Last Chat",value:lastChat,Icon:CalendarDays,tone:"bg-orange-500/10 text-orange-600"},
    {label:"Usage",value:usage?.messages ? "Chat activity recorded" : "No activity yet",Icon:BarChart3,tone:"bg-blue-500/10 text-blue-600"}
  ];

  return <section className="space-y-6 rounded-[1.75rem] border border-white/50 bg-charcoal-900/55 p-4 text-ink sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight lg:text-3xl">Projects &amp; recorded usage</h2>
        <p className="mt-1 text-sm text-steel-400">Message counts reflect recorded chat history.</p>
      </div>
      {overview.projects.length>1 && <label className="flex w-full flex-col gap-1 text-sm font-semibold sm:w-auto">
        Project
        <select className="min-h-11 max-w-full rounded-xl border border-indigo-300/60 bg-charcoal-900 px-3 sm:min-w-48" value={String(project.id)} disabled={saving || deleting}
          onChange={event=>{setSelected(event.target.value);setPanel("details");}}>
          {overview.projects.map(item=><option key={item.id} value={String(item.id)}>{item.name}</option>)}
        </select>
      </label>}
    </header>

    {pending.length>0 && <section className="space-y-2 rounded-2xl border border-indigo-300/40 bg-charcoal-900 p-4">
      <h3 className="font-extrabold">Pending Approvals <span className="text-steel-400">· {pending.length}</span></h3>
      <p className="text-sm text-steel-400">Approval activates the application and publishes its API in Swagger UI.</p>
      {pending.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-300/30 p-3">
        <div><strong className="break-all">{item.name}</strong><p className="text-xs text-steel-400">{item.project_code} · {item.created_by||"Unknown creator"}</p></div>
        <button type="button" disabled={saving||deleting} className={`${projectAction} disabled:opacity-60`} onClick={()=>approve(item)}>Approve Application</button>
      </div>)}
    </section>}

    {project ? <article key={project.id} className="rounded-[1.5rem] bg-gradient-to-br from-sky-400 via-indigo-400 to-violet-500 p-[2px] shadow-[0_12px_26px_rgba(66,76,157,0.18)]">
      <div className="overflow-hidden rounded-[1.4rem] bg-charcoal-900">
        <div className="relative isolate overflow-hidden border-b border-indigo-400/15 bg-gradient-to-br from-transparent via-indigo-400/5 to-sky-400/20 p-4 sm:p-6 lg:p-8">
          <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[32%] object-cover opacity-85 [mask-image:linear-gradient(to_right,transparent,#000_45%)] lg:block"/>
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start lg:max-w-[73%] lg:gap-6">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl border border-white/50 bg-gradient-to-br from-cyan-400 via-blue-600 to-violet-600 text-white shadow-lg sm:size-24 lg:size-28">
              <FolderKanban className="size-8 sm:size-12" aria-hidden="true"/>
            </div>
            <div className="min-w-0 sm:border-l sm:border-indigo-400/25 sm:pl-5">
              <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                <h3 className="break-all text-2xl font-black tracking-tight lg:text-4xl">{project.name}</h3>
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${project.is_active?"bg-emerald-100 text-emerald-800":"bg-slate-200 text-slate-700"}`}>
                  <span className="size-2 rounded-full bg-current" aria-hidden="true"/>{project.approval_status==="pending"?"Pending approval":project.is_active?"Live":"Inactive"}
                </span>
              </div>
              <p className="mt-1 break-all text-sm font-medium text-steel-400">{project.project_code} · {project.approval_status==="pending"?"Pending approval":project.is_active?"Active":"Inactive"}</p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <span className="flex items-center gap-2"><UserCircle size={18} className="shrink-0"/> Owner ID: {project.owner_user_id||"Unassigned"}</span>
                <span className="flex min-w-0 items-center gap-2"><Layers size={18} className="shrink-0"/> <span className="break-all">Original creator: {project.created_by||"Unknown"}</span></span>
              </div>
              {project.description && <p className="mt-3 break-words text-sm text-steel-400">{project.description}</p>}
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 px-4 py-4 min-[420px]:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {metrics.map(({label,value,Icon,tone})=><div key={label} className={`flex min-w-0 items-center gap-3 rounded-2xl border border-indigo-300/20 p-3 ${tone.split(" ")[0]}`}>
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={23} aria-hidden="true"/></span>
            <div className="min-w-0">
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className={typeof value==="number"?"text-xl font-extrabold tabular-nums":"break-words text-sm text-steel-400"}>{typeof value==="number"?value.toLocaleString():value}</dd>
            </div>
          </div>)}
        </dl>

        <div className="flex flex-wrap gap-3 border-t border-indigo-400/15 px-4 py-4 sm:px-6">
          <button type="button" aria-controls="project-detail-panel" aria-pressed={panel==="owner"} onClick={()=>setPanel("owner")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-700 px-4 py-2 text-sm font-bold text-white shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 aria-pressed:ring-2 aria-pressed:ring-violet-400"><UserPlus size={18}/> Assign owner</button>
          <button type="button" aria-controls="project-detail-panel" aria-pressed={panel==="usage"} onClick={()=>setPanel("usage")} className={`${projectAction} aria-pressed:bg-indigo-500/15`}><BarChart3 size={18}/> View usage</button>
          <button type="button" aria-controls="project-detail-panel" aria-pressed={panel==="settings"} onClick={()=>setPanel("settings")} className={`${projectAction} aria-pressed:bg-indigo-500/15`}><Settings size={18}/> Project settings</button>
            <button type="button" disabled={saving || deleting} onClick={()=>setDeleteOpen(true)} className="inline-flex sm:ml-auto min-h-11 items-center gap-2 rounded-xl border border-rose-300 bg-rose-100 px-4 py-2 text-sm font-bold text-rose-800 hover:bg-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50">
              <Trash2 size={18} aria-hidden="true"/> {deleting?"Deleting…":"Delete Project"}
            </button>
          {deleteOpen && <DeleteConfirmation title="Delete Project" name={project.name}
            description="This permanently removes the chatbot configuration and unassigns its users."
            onClose={()=>setDeleteOpen(false)} onConfirm={removeProject}/>}
        </div>
        <section id="project-detail-panel" aria-labelledby="project-detail-heading" className="space-y-4 border-t border-indigo-400/15 bg-indigo-400/5 p-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 id="project-detail-heading" className="text-base font-extrabold">
              {{details:"Project Details",owner:"Assign Owner",usage:"Recorded Usage",settings:"Project Settings"}[panel]}
            </h4>
            {panel!=="details" && <button type="button" onClick={()=>setPanel("details")} className="rounded-lg px-2 py-1 text-sm font-semibold text-ink underline decoration-indigo-400 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">Back to project details</button>}
          </div>

          {panel==="details" && <ProjectDetailFields fields={[
            ["Project name",project.name],
            ["Project code",project.project_code],
            ["Status",project.approval_status==="pending"?"Pending approval":project.is_active?"Active":"Inactive"],
            ["Owner ID",project.owner_user_id||"Unassigned"],
            ["Original creator",project.created_by||"Unknown"],
            ["Created",project.created_at?new Date(project.created_at).toLocaleDateString():"Unknown"],
            ["Description",project.description||"No description provided"]
          ]}/>}

          {panel==="usage" && <ProjectDetailFields fields={[
            ["Questions",(usage?.questions||0).toLocaleString()],
            ["Messages",(usage?.messages||0).toLocaleString()],
            ["Last chat",lastChat],
            ["Activity",usage?.messages?"Chat activity recorded":"No chat activity yet"]
          ]}/>}

          {panel==="settings" && <ProjectDetailFields fields={[
              ["Project code",project.project_code],
              ["Configured status",project.approval_status==="pending"?"Pending approval":project.is_active?"Active":"Inactive"],
              ["Current owner ID",project.owner_user_id||"Unassigned"]
            ]}/>}

          {panel==="owner" && <form onSubmit={assignOwner} className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold">New owner ID<input name="owner" type="number" min="1" step="1" required className="min-h-11 w-48 max-w-full rounded-xl border border-indigo-300/60 bg-charcoal-900 px-3"/></label>
            <button type="submit" disabled={saving || deleting} className={`${projectAction} disabled:opacity-50`}>{saving?"Saving…":"Transfer ownership"}</button>
            <p className="basis-full text-xs text-steel-400">Current owner: {project.owner_user_id||"Unassigned"}. Use the ID of a verified workspace account.</p>
          </form>}
        </section>
      </div>
    </article> : <p className="rounded-xl border border-indigo-300/30 p-4 text-sm text-steel-400">No projects registered.</p>}
  </section>;
}


function ProjectDetailFields({fields}){
  return <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {fields.map(([label,value])=><div key={label} className={`min-w-0 rounded-xl border border-indigo-300/30 bg-charcoal-900/75 px-3 py-2 ${label==="Description"?"sm:col-span-2 xl:col-span-3":""}`}>
      <dt className="text-xs font-medium text-steel-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold">{value}</dd>
    </div>)}
  </dl>;
}
