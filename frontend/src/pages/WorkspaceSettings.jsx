import { useState } from "react";
import { CalendarDays, Crown, Layers, Mail, Phone, FileText, Save, Search, ShieldCheck, SlidersHorizontal, Trash2, UserRound, UsersRound } from "lucide-react";
import ThemeToggle from "../components/ThemeToggle";
import { useConfirmation } from "../components/ConfirmationDialog";

const sections = [
  ["users","User Management",UsersRound],
  ["profile","Profile Settings",UserRound],
  ["workspace","Workspace Access",Layers],
  ["security","Security & Authentication",ShieldCheck],
  ["preferences","System Preferences",SlidersHorizontal],
];
const control = "min-h-10 rounded-xl border border-indigo-300/50 bg-charcoal-900 px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500";
const surface = "min-w-0 rounded-[1.35rem] border border-white/70 bg-charcoal-900/75 shadow-[0_8px_24px_rgba(57,64,155,0.13)]";

function roleLabel(role) {
  return {super_admin:"Super Admin",admin:"Admin",client:"User",user:"User"}[role] || "—";
}

function createdLabel(date) {
  return date ? new Date(date).toLocaleDateString() : "—";
}

export default function WorkspaceSettings({ profile, auth, overview, projects, page, onPageChange, onSaveAccess, onDeleteUser, onSaveProfile, loading }) {
  const isAdmin=auth?.role==="super_admin";
  const [active,setActive]=useState(isAdmin?"users":"profile");
  const username=profile?.username || auth?.username || "Workspace user";
  const visibleSections=isAdmin?sections:sections.slice(1);
  const [,title,SectionIcon]=visibleSections.find(([id])=>id===active) || visibleSections[0];
  const assignedName=projects.find(project=>project.id===profile?.project_id)?.name;
  const summary=[
    ["Username",username,UserRound,"bg-sky-500/10","bg-sky-200 text-blue-800"],
    ["Email",profile?.email||auth?.email||"—",Mail,"bg-violet-500/10","bg-violet-200 text-violet-800"],
    ["Role",roleLabel(profile?.role||auth?.role),ShieldCheck,"bg-emerald-500/10","bg-emerald-100 text-emerald-800"],
    ["Created On",createdLabel(profile?.created_at),CalendarDays,"bg-orange-500/10","bg-orange-100 text-orange-800"],
  ];

  return <section className="space-y-4" aria-label="Settings">
    <header className="relative isolate flex min-h-36 items-center gap-4 overflow-hidden rounded-[1.4rem] border border-white/30 bg-gradient-to-r from-violet-950 via-blue-900 to-indigo-950 p-5 text-white shadow-lg sm:gap-7 sm:px-8">
      <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[32%] object-cover [mask-image:linear-gradient(to_right,transparent,#000_47%)] md:block"/>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 to-blue-500 text-3xl font-extrabold shadow-md sm:size-20" aria-hidden="true">{username.charAt(0).toUpperCase()}</span>
      <div className="min-w-0 md:max-w-[57%]"><h1 className="text-3xl font-black tracking-tight sm:text-4xl">My Profile</h1><p className="mt-2 text-sm text-indigo-100 sm:text-base">Manage your account details, profile information, and workspace access.</p></div>
    </header>

    <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {summary.map(([label,value,Icon,background,tone])=><div key={label} className={`flex min-w-0 items-center gap-3 rounded-2xl p-3 ${background}`}>
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={22} aria-hidden="true"/></span>
        <div className="min-w-0"><dt className="text-xs font-medium sm:text-sm">{label}</dt><dd className="break-words text-sm font-extrabold sm:text-base">{value}</dd></div>
      </div>)}
    </dl>

    <div className="grid items-stretch gap-4 min-[1100px]:grid-cols-[minmax(190px,235px)_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className={`${surface} flex flex-wrap gap-2 p-3 min-[1100px]:grid min-[1100px]:content-start`}>
        {visibleSections.map(([id,label,Icon])=><button type="button" key={id} aria-current={active===id?"page":undefined} onClick={()=>setActive(id)}
          className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-indigo-400/10 focus-visible:outline focus-visible:outline-indigo-500 aria-[current=page]:bg-violet-700 aria-[current=page]:text-white">
          <Icon size={19} className="shrink-0" aria-hidden="true"/>{label}
        </button>)}
      </nav>

      <section className={`${surface} overflow-hidden`} aria-labelledby="settings-panel-title">
        <header className="flex items-center gap-3 border-b border-indigo-300/30 bg-indigo-400/10 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-violet-200 text-violet-800"><SectionIcon size={23} aria-hidden="true"/></span>
          <div><h2 id="settings-panel-title" className="text-xl font-extrabold tracking-tight">{active==="profile"?"Personal Information":title}</h2>
          {active==="profile" && <p className="text-sm text-steel-400">Update and save your profile details.</p>}
          {active==="users" && <p className="text-sm text-steel-400">Manage registered users, roles, and project access.</p>}</div>
        </header>
        <div className="p-4">
          {active==="users" && isAdmin && (overview ? <UserManagement overview={overview} page={page} onPageChange={onPageChange} onSaveAccess={onSaveAccess} onDeleteUser={onDeleteUser}/> : <p role="status" className="text-sm text-steel-400">{loading?"Loading accounts…":"User management unavailable."}</p>)}
          {active==="profile" && (profile ? <PersonalInformation profile={profile} onSave={onSaveProfile}/> : <p role="status" className="text-sm text-steel-400">Profile details are unavailable until loaded.</p>)}
          {active==="workspace" && <Fields items={[["Role",roleLabel(profile?.role||auth?.role)],["Project access",isAdmin?"All applications":assignedName||"Not assigned"]]}/>}
          {active==="security" && <Fields items={[["Account status",profile ? profile.is_active?"Active":"Disabled" : "—"],["Automatic session renewal",auth?.refresh_token?"Enabled":"Unavailable"]]}/>}
          {active==="preferences" && <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-300/30 p-3"><span className="text-sm font-semibold">Color theme</span><ThemeToggle/></div>}
        </div>
      </section>
    </div>
  </section>;
}

function PersonalInformation({profile,onSave}) {
  const values=()=>({full_name:profile.full_name||"",profile_phone:profile.profile_phone||"",bio:profile.bio||""});
  const [draft,setDraft]=useState(values);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState(null);
  const original=values();
  const dirty=Object.keys(original).some(key=>draft[key]!==original[key]);
  const fieldClass=`${control} w-full pl-10 read-only:bg-indigo-400/10`;
  const fields=[
    ["Full Name","full_name",UserRound,"text",draft.full_name,100],
    ["Username","username",UserRound,"text",profile.username],
    ["Email Address","email",Mail,"email",profile.email],
    ["Role","role",ShieldCheck,"text",roleLabel(profile.role)],
    ["Phone Number","profile_phone",Phone,"tel",draft.profile_phone,32],
    ["Date of Creation","created",CalendarDays,"text",createdLabel(profile.created_at)],
  ];

  function update(key,value) {
    setDraft(current=>({...current,[key]:value}));
    setMessage(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (!dirty || saving) return;
    setMessage(null);
    setSaving(true);
    try {
      const saved=await onSave(draft);
      setDraft({full_name:saved.full_name||"",profile_phone:saved.profile_phone||"",bio:saved.bio||""});
      setMessage({text:"Profile saved."});
    } catch(error) {
      setMessage({text:error.message,error:true});
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={submit}>
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6">
      {fields.map(([label,key,Icon,type,value,maxLength])=><label key={key} className="grid min-w-0 gap-1.5 text-sm font-bold">
        {label}
        <span className="relative">
          <Icon size={17} className="pointer-events-none absolute left-3 top-3 text-steel-400" aria-hidden="true"/>
          <input className={fieldClass} type={type} value={value??""} maxLength={maxLength} required={key==="full_name"} readOnly={!maxLength}
            disabled={saving&&Boolean(maxLength)} placeholder={key==="profile_phone"?"Enter phone number":undefined}
            onChange={maxLength?event=>update(key,event.target.value):undefined}/>
        </span>
      </label>)}
      <label className="grid gap-1.5 text-sm font-bold sm:col-span-2">Bio / About
        <span className="relative">
          <FileText size={17} className="pointer-events-none absolute left-3 top-3 text-steel-400" aria-hidden="true"/>
          <textarea className={`${fieldClass} min-h-20 py-2`} placeholder="Tell us about yourself…" maxLength={500} value={draft.bio} disabled={saving} onChange={event=>update("bio",event.target.value)}/>
        </span>
      </label>
    </div>
    {message && <p className={`mt-3 text-sm ${message.error?"text-rose-600":"text-emerald-700"}`} role={message.error?"alert":"status"}>{message.text}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-indigo-300/30 pt-4">
      <button type="button" disabled={!dirty||saving} className={`${control} font-bold disabled:opacity-50`} onClick={()=>{setDraft(values());setMessage(null);}}>Cancel</button>
      <button type="submit" disabled={!dirty||saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-bold text-white disabled:opacity-50"><Save size={16} aria-hidden="true"/>{saving?"Saving…":"Save Changes"}</button>
    </div>
  </form>;
}

function Fields({items}) {
  return <dl className="grid gap-3 sm:grid-cols-2">{items.map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-indigo-300/30 p-3"><dt className="text-xs text-steel-400">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{value}</dd></div>)}</dl>;
}

function UserManagement({overview,page,onPageChange,onSaveAccess,onDeleteUser}) {
  const [query,setQuery]=useState("");
  const [role,setRole]=useState("");
  const [status,setStatus]=useState("");
  const term=query.trim().toLowerCase();
  const users=overview.users.filter(user=>
    (!term||`${user.username} ${user.email}`.toLowerCase().includes(term)) &&
    (!role||(role==="user"?["user","client"].includes(user.role):user.role===role)) &&
    (!status||Boolean(user.is_active)===(status==="active")));
  const pages=Math.max(1,Math.ceil(overview.counts.Users/200));
  return <>
    <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <label className="relative min-w-0"><Search size={17} className="pointer-events-none absolute left-3 top-3 text-steel-400" aria-hidden="true"/><input type="search" className={`${control} w-full pl-9`} aria-label="Search users on this page" placeholder="Search users by name or email…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <select className={control} aria-label="Filter by role" value={role} onChange={event=>setRole(event.target.value)}><option value="">All Roles</option><option value="super_admin">Super Admin</option><option value="admin">Admin</option><option value="user">User</option></select>
      <select className={control} aria-label="Filter by status" value={status} onChange={event=>setStatus(event.target.value)}><option value="">All Status</option><option value="active">Active</option><option value="disabled">Disabled</option></select>
    </div>
    <div tabIndex={0} aria-label="User management table" className="overflow-x-auto rounded-xl border border-indigo-300/35 focus-visible:outline focus-visible:outline-indigo-500">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead className="bg-indigo-400/10 text-xs uppercase"><tr>{["Username / Email","Role","Status","Project Access","Action"].map(label=><th key={label} className="px-3 py-2.5">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-indigo-300/25">
          {users.map(user=><UserRow key={`${user.id}-${user.role}-${user.project_id}`} user={user} projects={overview.projects} onSave={onSaveAccess} onDelete={onDeleteUser}/>)}
          {!users.length && <tr><td colSpan={5} className="p-4 text-center text-steel-400">No users match the filters on this page.</td></tr>}
        </tbody>
      </table>
    </div>
    {pages>1 && <nav aria-label="User pages" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm"><button type="button" className="studio-secondary" disabled={page===1} onClick={()=>onPageChange(page-1)}>Previous</button><span>Page {page} of {pages} · Filters apply to this page</span><button type="button" className="studio-secondary" disabled={page>=pages} onClick={()=>onPageChange(page+1)}>Next</button></nav>}
  </>;
}

function UserRow({user,projects,onSave,onDelete}) {
  const confirm = useConfirmation();
  const locked=user.role==="super_admin";
  const [role,setRole]=useState(user.role==="admin"?"admin":"client");
  const [project,setProject]=useState(String(user.project_id??""));
  const [saving,setSaving]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const [deleteError,setDeleteError]=useState("");
  const busy=saving||deleting;

  async function remove() {
    if (busy || !await confirm({
      title: "Delete user?",
      message: `The account “${user.username}” will be permanently removed and lose workspace access.`,
      action: "Delete user",
      destructive: true,
    })) return;
    setDeleteError("");
    setDeleting(true);
    try { setDeleteError(await onDelete(user.id) || ""); }
    finally { setDeleting(false); }
  }

  async function save() {
    setSaving(true);
    try { await onSave(user.id,role,project===""?null:Number(project)); }
    finally { setSaving(false); }
  }

  return <tr>
    <th scope="row" className="px-3 py-2.5"><div className="flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-200 text-sm font-bold text-violet-800" aria-hidden="true">{(user.username||"?").charAt(0).toUpperCase()}</span>
      <div className="min-w-0"><span className="block font-bold">{user.username}</span><span className="block break-all text-xs font-normal text-steel-400">{user.email}</span><span className="block text-xs font-normal text-steel-400">ID {user.id} · {createdLabel(user.created_at)}</span></div>
    </div></th>
    <td className="px-3 py-2.5">{locked?<span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-violet-100 px-2 py-1 text-xs font-bold text-violet-900"><Crown size={14}/> Super Admin</span>:<select className={control} aria-label={`Role for ${user.username}`} disabled={busy} value={role} onChange={event=>setRole(event.target.value)}><option value="client">User</option><option value="admin">Admin</option></select>}</td>
    <td className="px-3 py-2.5"><span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-bold ${user.is_active?"bg-emerald-100 text-emerald-900":"bg-orange-100 text-orange-900"}`}><span className="size-2 rounded-full bg-current" aria-hidden="true"/>{user.is_active?"Active":"Disabled"}</span></td>
    <td className="px-3 py-2.5">{locked?"All applications":<select className={`${control} max-w-44`} aria-label={`Project for ${user.username}`} disabled={busy} value={project} onChange={event=>setProject(event.target.value)}>
      <option value="">Unassigned</option>
      {projects.filter(item=>(item.is_active && (!item.approval_status || item.approval_status === "approved")) || item.id === user.project_id).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      {user.project_id!=null && !projects.some(item=>item.id===user.project_id) && <option value={user.project_id}>Project {user.project_id}</option>}
    </select>}</td>
    <td className="px-3 py-2.5">{locked?<span aria-label="Access is managed by the system">—</span>:<div className="grid justify-items-start gap-1.5"><button type="button" disabled={busy} onClick={save} className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-violet-400/60 px-2.5 text-sm font-bold hover:bg-violet-400/10 disabled:opacity-50"><Save size={15} aria-hidden="true"/> {saving?"Saving…":"Save Access"}</button>
      <button type="button" disabled={busy} onClick={remove} aria-label={`Delete user ${user.username}`} className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-300 bg-rose-50 px-2.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"><Trash2 size={14} aria-hidden="true"/> {deleting?"Deleting…":"Delete User"}</button>
      {deleteError && <p className="max-w-48 text-xs text-rose-600" role="alert">{deleteError}</p>}
    </div>}</td>
  </tr>;
}
