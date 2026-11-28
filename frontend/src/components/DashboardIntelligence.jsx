import { useEffect, useId, useState } from "react";
import { Activity, ArrowRight, BarChart3, BookOpen, Bot, BrainCircuit, CheckCircle2, CircleAlert, Cpu, Layers, MessagesSquare, Monitor, PieChart, Target, UserCheck, Users } from "lucide-react";
import { apiRequest } from "../api/httpClient";
import { curve } from "./ConversationVolume";

const panel = "min-w-0 rounded-[1.25rem] border border-indigo-300/50 bg-charcoal-900/75 p-4 shadow-[0_7px_18px_rgba(57,64,155,0.11)] sm:p-5";
const metrics = [
  ["Users",Users,"bg-sky-500/10","bg-sky-200 text-blue-800"],
  ["Active users",UserCheck,"bg-emerald-500/10","bg-emerald-100 text-emerald-800"],
  ["Applications",Layers,"bg-violet-500/10","bg-violet-200 text-violet-800"],
  ["Endpoints",Monitor,"bg-orange-500/10","bg-orange-100 text-orange-800"],
  ["Intents",Target,"bg-pink-500/10","bg-pink-100 text-pink-800"],
  ["Knowledge items",BookOpen,"bg-indigo-500/10","bg-indigo-200 text-indigo-800"],
  ["Conversations",MessagesSquare,"bg-blue-500/10","bg-sky-200 text-blue-800"],
];
const activitySeries = [
  ["messages","Messages","#7937ef"],
  ["questions","Questions","#137bf4"],
  ["projects","Projects with activity","#008a78"],
];
const dateLabel = new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",timeZone:"UTC"});

export default function DashboardIntelligence({overview,revision,onNavigate}){
  const [snapshot,setSnapshot]=useState(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    setSnapshot(null);
    setFailed(false);
    apiRequest("/api/auth/ai-diagnostics",{signal:controller.signal,silent:true})
      .then(({data})=>{if(!controller.signal.aborted) setSnapshot({data,checkedAt:new Date()});})
      .catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[revision]);

  const diagnostics=snapshot?.data;
  const services=[
    ["NLP","Intent routing",BrainCircuit,diagnostics?.nlp?"Reachable":"Unavailable",diagnostics?.nlp],
    ["NLTK","Text analysis",BookOpen,diagnostics?.nltk||"Not verified",Boolean(diagnostics?.nltk)],
    ["RAG","Knowledge retrieval",Layers,diagnostics?.rag?`${diagnostics.rag.knowledge_items} items`:"Unavailable",Boolean(diagnostics?.rag)],
    ["LLM","Generative AI",Cpu,diagnostics?.llm?.ready?"Model loaded":diagnostics?.llm?.reachable?"Not loaded":"Unavailable",diagnostics?.llm?.ready],
  ];
  const active=overview.projects.filter(project=>project.is_active).length;
  const usage=overview.usage||[];
  const entries=[
    ["Questions",usage.reduce((sum,item)=>sum+(item.questions||0),0),"#7937ef"],
    ["Messages",usage.reduce((sum,item)=>sum+(item.messages||0),0),"#137bf4"],
    ["Active projects",active,"#008a78"],
    ["Inactive projects",overview.projects.length-active,"#858eb7"],
  ];

  return <section className="space-y-4" aria-label="Platform analytics">
    <header className="relative isolate flex min-h-32 items-center gap-4 overflow-hidden rounded-2xl border border-violet-400/60 bg-gradient-to-r from-indigo-950 via-blue-900 to-violet-900 p-5 text-white shadow-lg sm:gap-6 sm:px-7">
      <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[36%] object-cover [mask-image:linear-gradient(to_right,transparent,#000_50%)] md:block"/>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-700 sm:size-16"><Bot className="size-7 sm:size-9" aria-hidden="true"/></span>
      <div className="md:max-w-[58%]"><p className="text-xs font-bold uppercase tracking-widest text-indigo-100">Platform Analytics</p><h1 className="mt-1 text-3xl font-black tracking-tight">Platform Insights</h1><p className="mt-1 text-sm text-indigo-100">Recorded usage and model health across your workspace.</p></div>
    </header>

    <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {metrics.map(([label,Icon,background,tone])=><article key={label} className={`flex min-w-0 items-center gap-3 rounded-2xl border border-indigo-300/25 p-3 shadow-sm ${background}`}>
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={23} aria-hidden="true"/></span>
        <div><h2 className="text-xs font-semibold capitalize sm:text-sm">{label}</h2><strong className="text-2xl font-extrabold tabular-nums">{overview.counts[label]?.toLocaleString()??"—"}</strong></div>
      </article>)}
    </div>

    <div className="grid gap-4 min-[1160px]:grid-cols-[1.65fr_1fr]">
      <ActivityChart series={overview.dailyActivity}/>
      <ActivityDistribution entries={entries}/>
    </div>

    <div className="grid gap-4 min-[1160px]:grid-cols-[1.65fr_1fr]">
      <section className={panel}>
        <Heading Icon={Layers} title="AI Model Status" caption="Availability of connected AI services."/>
        <div className="mt-4 grid grid-cols-1 gap-2 min-[430px]:grid-cols-2 xl:grid-cols-4">
          {services.map(([name,caption,Icon,status,ok])=><article key={name} className="rounded-xl border border-indigo-300/25 bg-charcoal-900/65 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5"><Icon size={17} className="text-indigo-500" aria-hidden="true"/><h3 className="font-bold">{name}</h3><span className={`break-all rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${diagnostics&&ok?"bg-emerald-100 text-emerald-900":"bg-indigo-100 text-indigo-900"}`}>{diagnostics?status:failed?"Unknown":"Checking…"}</span></div>
            <p className="mt-1 text-xs text-steel-400">{caption}</p>
          </article>)}
        </div>
      </section>
      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Heading Icon={Activity} title="Recent Diagnostics" caption="Results from the latest service check."/>
          <button type="button" onClick={()=>onNavigate("models")} className="inline-flex items-center gap-1 rounded-xl border border-indigo-300/60 px-2.5 py-1.5 text-xs font-bold">View all <ArrowRight size={14} aria-hidden="true"/></button>
        </div>
        {snapshot ? <ul className="mt-3 divide-y divide-indigo-300/20">
          {services.map(([name,,,status,ok])=>{
            const Icon=ok?CheckCircle2:CircleAlert;
            return <li key={name} className="flex flex-wrap items-center gap-2 py-1.5 text-xs sm:text-sm">
              <Icon size={15} className={ok?"text-emerald-600":"text-amber-600"} aria-hidden="true"/>
              <span className="flex-1 break-words">{name} · {status}</span>
              <time className="text-xs text-steel-400" dateTime={snapshot.checkedAt.toISOString()}>{snapshot.checkedAt.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</time>
            </li>;
          })}
        </ul> : <p className="mt-4 text-sm text-steel-400" role="status">{failed?"Diagnostics unavailable.":"Checking services…"}</p>}
      </section>
    </div>
  </section>;
}

function Heading({Icon,title,caption}){
  return <div className="flex items-start gap-2.5"><Icon size={23} className="mt-0.5 shrink-0 text-violet-600" aria-hidden="true"/><div><h2 className="text-base font-extrabold sm:text-lg">{title}</h2>{caption&&<p className="text-xs text-steel-400">{caption}</p>}</div></div>;
}

function ActivityChart({series}){
  const [range,setRange]=useState(7);
  const gradientId=useId();
  const counts=new Map((series||[]).map(day=>[day._id,day]));
  const today=new Date();
  const days=Array.from({length:range},(_,index)=>{
    const date=new Date(today);
    date.setUTCDate(today.getUTCDate()-range+1+index);
    return {date,...counts.get(date.toISOString().slice(0,10))};
  });
  const max=Math.max(4,...days.flatMap(day=>activitySeries.map(([key])=>day[key]||0)));
  const step=Math.ceil(max/4);
  const x=index=>35+index*550/(range-1);
  const y=value=>143-value/(step*4)*120;
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <Heading Icon={BarChart3} title="AI Engine & Platform Activity" caption="Daily recorded usage (UTC)."/>
      <select value={range} onChange={event=>setRange(Number(event.target.value))} aria-label="Activity date range" className="rounded-xl border border-indigo-300/50 bg-charcoal-900 px-2 py-1.5 text-sm font-semibold">
        <option value={7}>Last 7 Days</option><option value={30}>Last 30 Days</option><option value={90}>Last 90 Days</option>
      </select>
    </div>
    {Array.isArray(series) ? <>
      <svg className="mt-3 block w-full" viewBox="0 0 610 171" role="img" aria-label={`Daily messages, questions and projects with activity over the last ${range} days`}>
        <defs>{activitySeries.map(([key,,color])=><linearGradient key={key} id={`${gradientId}-${key}`} x2="0" y2="100%"><stop stopColor={color} stopOpacity=".29"/><stop offset="100%" stopColor={color} stopOpacity=".03"/></linearGradient>)}</defs>
        {[0,1,2,3,4].map(tick=><g key={tick}><line x1="35" x2="585" y1={y(tick*step)} y2={y(tick*step)} stroke="currentColor" opacity=".12"/><text x="28" y={y(tick*step)+4} textAnchor="end" fill="currentColor" fontSize="11">{tick*step}</text></g>)}
        {activitySeries.map(([key,,color])=>{
          const points=days.map((day,index)=>[x(index),y(day[key]||0)]);
          const line=curve(points);
          return <g key={key}><path d={`${line} L 585 143 H 35 Z`} fill={`url(#${gradientId}-${key})`}/><path d={line} stroke={color} strokeWidth="2" fill="none"/>
            {range===7 && points.map(([px,py],index)=><circle key={index} cx={px} cy={py} r="2.5" fill="white" stroke={color}/>)}</g>;
        })}
        {Array.from({length:7},(_,i)=>Math.round(i*(range-1)/6)).map(index=><text key={index} x={x(index)} y="162" textAnchor="middle" fill="currentColor" fontSize="10">{dateLabel.format(days[index].date)}</text>)}
      </svg>
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">{activitySeries.map(([key,label,color])=><span key={key} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{backgroundColor:color}}/>{label}</span>)}</div>
    </> : <p className="mt-4 text-sm text-steel-400">Daily activity is unavailable.</p>}
  </section>;
}

function ActivityDistribution({entries}){
  const total=entries.reduce((sum,[,value])=>sum+value,0);
  let start=0;
  return <section className={panel}>
    <Heading Icon={PieChart} title="Platform Activity" caption="All-time usage and current project counts."/>
    <div className="mt-4 flex flex-wrap items-center justify-center gap-4 sm:flex-nowrap">
      <div className="relative grid size-36 shrink-0 place-items-center">
        <svg viewBox="0 0 120 120" aria-hidden="true" className="absolute inset-0 size-full">
          <circle cx="60" cy="60" r="49" fill="none" stroke="currentColor" opacity=".12" strokeWidth="13"/>
          {entries.map(([label,value,color])=>{
            const portion=total?value/total*100:0;
            const offset=start;
            start+=portion;
            return portion>0&&<circle key={label} cx="60" cy="60" r="49" pathLength="100" fill="none" stroke={color} strokeWidth="13" transform="rotate(-90 60 60)" strokeDasharray={`${portion} ${100-portion}`} strokeDashoffset={-offset}/>;
          })}
        </svg>
        <div className="text-center"><span className="block text-xs">Total</span><strong className="text-3xl font-black">{total.toLocaleString()}</strong></div>
      </div>
      <dl className="grid min-w-[10rem] flex-1 gap-2 text-xs">{entries.map(([label,value,color])=><div key={label} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{backgroundColor:color}}/><dt className="flex-1">{label}</dt><dd className="whitespace-nowrap font-bold">{value.toLocaleString()} ({total?Math.round(value/total*100):0}%)</dd></div>)}</dl>
    </div>
  </section>;
}
