import { useEffect, useState } from "react";
import { Database, Layers, Table2 } from "lucide-react";
import { apiRequest } from "../api/httpClient";
import { listProjects } from "../api/projectsApi";

const surface = "min-w-0 rounded-2xl border border-indigo-300/40 bg-charcoal-900/75 p-4 shadow-md";
const field = "min-h-10 w-full rounded-xl border border-indigo-300/55 bg-charcoal-900 px-3 text-sm";
const engines = {mongodb:"MongoDB",postgresql:"PostgreSQL",mysql:"MySQL",mssql:"SQL Server",sqlite:"SQLite",supabase:"Supabase (PostgreSQL)"};

export default function DatabaseDetails({onOpenApplications}) {
  const [catalog,setCatalog]=useState(null);
  const [catalogError,setCatalogError]=useState("");
  const [selection,setSelection]=useState("");
  const [resourceName,setResourceName]=useState("");

  useEffect(()=>{
    let active=true;
    listProjects().then(({data})=>{
      if(active) setCatalog(data.filter(project=>project.db_access_enabled));
    }).catch(error=>{
      if(active) setCatalogError(error.message);
    });
    return ()=>{active=false;};
  },[]);

  const project=catalog?.find(item=>String(item.id)===selection) || catalog?.[0];
  const resources=(project?.metadata?.universal?.resources || []).filter(item=>item?.source==="database");
  const resource=resources.find(item=>item.name===resourceName) || resources[0];
  const engine=project?.db_config?.db_type;

  return <main className="control-content space-y-4">
    <header className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-indigo-950 via-blue-900 to-violet-800 p-5 text-white shadow-md sm:p-7">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/15"><Database aria-hidden="true"/></span>
      <div><h1 className="text-2xl font-extrabold sm:text-3xl">Database Details</h1><p className="text-sm text-indigo-100">Browse approved database resources and preview their records.</p></div>
    </header>
    {catalogError && <p role="alert" className="rounded-xl bg-rose-100 p-4 text-rose-900">{catalogError}</p>}
    {!catalog && !catalogError && <p role="status" className={surface}>Loading applications…</p>}
    {catalog?.length===0 && <section className={surface}><p>No applications have database access enabled.</p><button type="button" className="studio-secondary mt-3" onClick={onOpenApplications}>Open Applications</button></section>}
    {project && <div className="grid items-start gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
      <aside className={surface}>
        <label className="grid gap-2 text-sm font-bold">Application
          <select className={field} value={project.id} onChange={event=>{setSelection(event.target.value);setResourceName("");}}>
            {catalog.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <dl className="mt-4 grid gap-2 text-sm">
          <div><dt className="text-steel-400">Engine</dt><dd className="font-semibold">{engines[engine] || engine || "Unknown"}</dd></div>
          <div><dt className="text-steel-400">Database name</dt><dd className="break-words font-semibold">{project.db_config?.db_name || "Connection default"}</dd></div>
        </dl>
        <h2 className="mt-5 flex items-center gap-2 font-bold"><Layers size={17} aria-hidden="true"/> {engine==="mongodb"?"Collections":"Tables"}</h2>
        <div className="mt-2 grid gap-2">
          {resources.map(item=><button type="button" key={item.name} aria-pressed={resource?.name===item.name} onClick={()=>setResourceName(item.name)}
            className="rounded-xl border border-indigo-300/30 px-3 py-2 text-left text-sm aria-pressed:bg-indigo-400/20">{item.name}</button>)}
        </div>
      </aside>
      <div className="min-w-0 space-y-4">
      <DatabaseSchema key={project.id} project={project}/>
      {resource ? <RecordPreview key={JSON.stringify([project.id,resource.name])} project={project} resource={resource}/> :
        <section className={surface}><h2 className="font-bold">No approved resources</h2><p className="mt-1 text-sm text-steel-400">Add tables or collections and their approved fields under the application’s Data Sources.</p><button type="button" className="studio-secondary mt-3" onClick={onOpenApplications}>Open Applications</button></section>}
      </div>
    </div>}
  </main>;
}

function DatabaseSchema({project}) {
  const [revision,setRevision]=useState(0);
  const [result,setResult]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    apiRequest(`/api/projects/${project.id}/database-schema`,{signal:controller.signal,silent:true})
      .then(({data})=>{if(!controller.signal.aborted) setResult({revision,data});})
      .catch(error=>{if(!controller.signal.aborted) setResult({revision,error:error.message});});
    return ()=>controller.abort();
  },[project.id,revision]);
  const current=result?.revision===revision ? result : null;
  return <section className={surface}>
    <h2 className="text-lg font-bold">Project Database Connection</h2>
    <p className="mt-1 text-sm text-steel-400">{project.name} · {project.project_code}</p>
    <dl className="mt-3 rounded-xl border border-indigo-300/35 p-3">
      <dt className="text-xs font-bold">Connection String (masked)</dt>
      <dd className="mt-1 break-all font-mono text-sm">{project.db_config?.masked_uri || "Connection details unavailable"}</dd>
    </dl>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Discovered Schema</h3>
      <button type="button" className="studio-secondary" disabled={!current} onClick={()=>setRevision(value=>value+1)}>Refresh schema</button>
    </div>
    {!current && <p role="status" className="mt-2 text-sm text-steel-400">Discovering schema…</p>}
    {current?.error && <p role="status" className="mt-2 text-sm text-steel-400">{current.error}</p>}
    {current?.data?.length===0 && <p className="mt-2 text-sm text-steel-400">No discoverable resources were found.</p>}
    <div className="mt-2 grid gap-2">
      {current?.data?.map(item=><details key={`${item.schema}.${item.table}`} className="rounded-xl border border-indigo-300/35 p-3">
        <summary className="cursor-pointer break-words font-semibold">{project.db_config?.db_type==="mongodb" ? item.table : [item.schema,item.table].filter(Boolean).join(".")} · {item.fields.length} fields</summary>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">{item.fields.map(field=><div key={field} className="flex flex-wrap justify-between gap-2 rounded-lg bg-indigo-400/10 px-2 py-1 text-sm"><dt className="break-all">{field}</dt><dd>{item.field_types?.[field] || "Unknown"}</dd></div>)}</dl>
      </details>)}
    </div>
  </section>;
}

function RecordPreview({project,resource}) {
  const [revision,setRevision]=useState(0);
  const [preview,setPreview]=useState(null);

  useEffect(()=>{
    const controller=new AbortController();
    apiRequest(`/api/projects/${project.id}/database-preview/${encodeURIComponent(resource.name)}`,{signal:controller.signal,silent:true})
      .then(({data})=>{if(!controller.signal.aborted) setPreview({revision,data});})
      .catch(error=>{if(!controller.signal.aborted) setPreview({revision,error:error.message});});
    return ()=>controller.abort();
  },[project.id,resource.name,revision]);

  const current=preview?.revision===revision ? preview : null;
  const data=current?.data;
  return <section className={surface} aria-busy={!current}>
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="flex items-center gap-2 text-xl font-bold"><Table2 size={20} aria-hidden="true"/> {resource.name}</h2><p className="text-sm text-steel-400">{[resource.schema,resource.table].filter(Boolean).join(".")}</p></div>
      <button type="button" className="studio-secondary" disabled={!current} onClick={()=>setRevision(value=>value+1)}>Refresh records</button>
    </header>
    <div className="mt-4 flex flex-wrap gap-2" aria-label="Approved fields">
      {resource.fields?.map(name=><span key={name} className="rounded-full bg-indigo-400/15 px-3 py-1 text-xs font-semibold">{name}{resource.field_types?.[name]?` · ${resource.field_types[name]}`:""}</span>)}
    </div>
    {!current && <p role="status" className="mt-4 text-sm">Loading records…</p>}
    {current?.error && <p role="alert" className="mt-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-900">{current.error}</p>}
    {data && <>
      <p className="my-3 text-sm text-steel-400">Showing {data.rows.length} records · Preview limit {data.limit ?? 20}</p>
      <div className="overflow-x-auto rounded-xl border border-indigo-300/35" tabIndex={0} aria-label="Database records">
        <table className="w-full text-left text-sm">
          <thead className="bg-indigo-400/15"><tr>{data.fields.map(name=><th key={name} scope="col" className="px-3 py-2">{name}</th>)}</tr></thead>
          <tbody className="divide-y divide-indigo-300/25">
            {data.rows.map((row,index)=><tr key={index}>{data.fields.map(name=><td key={name} className="min-w-24 whitespace-pre-wrap break-words px-3 py-2 align-top">{row[name]==null?"—":typeof row[name]==="object"?JSON.stringify(row[name]):String(row[name])}</td>)}</tr>)}
            {!data.rows.length && <tr><td colSpan={data.fields.length} className="px-3 py-4">No records found.</td></tr>}
          </tbody>
        </table>
      </div>
    </>}
  </section>;
}
