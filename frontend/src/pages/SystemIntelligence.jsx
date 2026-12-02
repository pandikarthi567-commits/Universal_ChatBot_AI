import { useEffect, useState } from "react";
import { BookOpen, BrainCircuit, Cloud, Code2, Cpu, Eye, Flame, Languages, Layers, Monitor, RefreshCw, Settings } from "lucide-react";
import { apiRequest } from "../api/httpClient";

const categories = [
  ["all", "All Models", Layers], ["nlp", "NLP", BrainCircuit], ["llm", "LLM", Cpu],
  ["rag", "RAG", BookOpen], ["framework", "Frameworks", Code2],
  ["provider", "Providers", Cloud], ["runtime", "Runtime", Monitor],
];

const components = [
  { name:"NLP", subtitle:"Natural Language Processing", description:"Core text processing and understanding", category:"nlp", Icon:BrainCircuit, tone:"bg-sky-200 text-blue-800", status:d=>d.nlp ? ["Service reachable","ok"] : ["Unavailable","warn"], setting:"The NLP service runs locally on port 8001." },
  { name:"NLTK", subtitle:"Natural Language Toolkit", description:"Toolkit for text analysis", category:"framework", Icon:Languages, tone:"bg-rose-100 text-rose-800", status:d=>d.nltk ? [d.nltk,"ok"] : ["Not verified","warn"], setting:"The NLP service reports the version installed in its Python environment." },
  { name:"RAG", subtitle:"Retrieval Augmented Generation", description:"Retrieves relevant passages from project knowledge", category:"rag", Icon:Layers, tone:"bg-sky-200 text-blue-800", status:d=>d.rag ? [`${d.rag.knowledge_items} items`,"ok"] : ["Unknown","neutral"], details:d=>d?.rag?.method, setting:"Knowledge items are managed in each project's workspace." },
  { name:"Machine Learning", subtitle:"Intent Classification", description:"TF-IDF and logistic regression classify project questions", category:"nlp", Icon:BrainCircuit, tone:"bg-sky-200 text-blue-800", status:d=>d.nlp ? ["NLP service reachable","ok"] : ["NLP service unavailable","warn"], setting:"Each project's classifier uses its profile examples or approved resource examples when available." },
  { name:"Agentic AI", subtitle:"Read-only Source Selection", description:"Suggests an approved resource when ordinary routing is uncertain", category:"llm", Icon:Settings, tone:"bg-indigo-100 text-indigo-900", status:d=>d.llm?.ready ? ["Local model ready","ok"] : ["Local model required","warn"], setting:"The backend validates the proposed resource against the selected project's approved sources." },
  { name:"Generative AI", subtitle:"Local Answer Generation", description:"Drafts answers from project evidence or multilingual general knowledge", category:"llm", Icon:Cpu, tone:"bg-indigo-100 text-indigo-900", status:d=>d.llm?.ready ? ["Local model ready","ok"] : ["Local model required","warn"], setting:"Generation uses the configured local LLM and its PyTorch runtime." },
  { name:"LLM", subtitle:"Large Language Model", description:"Generates chatbot responses", category:"llm", Icon:Cpu, tone:"bg-indigo-200 text-indigo-900", status:d=>d.llm?.ready ? ["Model loaded","ok"] : d.llm?.reachable ? ["Model not loaded","warn"] : ["Service offline","warn"], setting:"The Windows launcher checks local model generation before port 8002 starts serving requests." },
  { name:"Hugging Face Transformers", subtitle:"Transformers Library", description:"Model loading and inference", category:"framework", Icon:Code2, tone:"bg-amber-100 text-amber-900", status:d=>d.llm?.transformers ? [d.llm.transformers,"ok"] : d.llm?.reachable ? ["Missing","warn"] : ["Service offline","neutral"], setting:"The Transformers version is reported by the local LLM service on port 8002." },
  { name:"PyTorch", subtitle:"Deep Learning Framework", description:"Model execution backend", category:"framework", Icon:Flame, tone:"bg-pink-200 text-rose-900", status:d=>d.llm?.torch ? [d.llm.torch,"ok"] : d.llm?.reachable ? ["Missing","warn"] : ["Service offline","neutral"], setting:"The PyTorch version is reported by the local LLM service on port 8002." },
  { name:"Configured Model", subtitle:"Model Configuration", description:"The model reported by the local LLM service", category:"runtime", Icon:Settings, tone:"bg-indigo-100 text-indigo-900", status:d=>d.llm?.model ? [d.llm.model,"ok"] : ["Not configured","neutral"], setting:"The model is selected in the local LLM service configuration." },
  { name:"Device", subtitle:"Runtime Environment", description:"Device or accelerator used for inference", category:"runtime", Icon:Monitor, tone:"bg-blue-100 text-blue-900", status:d=>d.llm?.device ? [d.llm.device,"ok"] : ["Not loaded","neutral"], setting:"The local LLM service reports the device it uses for model execution." },
  { name:"AI Provider", subtitle:"Model Provider", description:"Provider handling model inference", category:"provider", Icon:Cloud, tone:"bg-cyan-200 text-blue-900", status:d=>d.provider ? [d.provider,"ok"] : ["Unknown","neutral"], setting:"This workspace reports the provider configured by the backend." },
];


const badges = {
  ok:"bg-emerald-100 text-emerald-900",
  warn:"bg-orange-100 text-orange-900",
  neutral:"bg-indigo-100 text-indigo-900",
};
const pill = "inline-flex min-h-9 items-center justify-center gap-2 rounded-full border border-indigo-300/60 px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500";

export default function SystemIntelligence({ query = "" }) {
  const [category,setCategory]=useState("all");
  const [expanded,setExpanded]=useState(null);
  const [diagnostics,setDiagnostics]=useState(null);
  const [revision,setRevision]=useState(0);

  useEffect(()=>{
    const controller=new AbortController();
    apiRequest("/api/auth/ai-diagnostics",{silent:true,signal:controller.signal})
      .then(({data})=>{if(!controller.signal.aborted) setDiagnostics({revision,data});})
      .catch(error=>{if(!controller.signal.aborted) setDiagnostics({revision,error:error.message});});
    return ()=>controller.abort();
  },[revision]);

  const current=diagnostics?.revision===revision ? diagnostics : null;
  const data=current?.data;
  const cards=components.map(component=>({
    ...component,
    status:data ? component.status(data) : [current?.error ? "Unknown" : "Checking…","neutral"],
  })).filter(card=>(category==="all" || card.category===category) &&
    [card.name,card.subtitle,card.description,card.status[0]].some(value=>value.toLowerCase().includes(query.toLowerCase())));

  return <main className="control-content space-y-5">
    <header className="relative isolate flex min-h-36 items-center gap-4 overflow-hidden rounded-2xl border border-violet-400/60 bg-gradient-to-r from-indigo-950 via-blue-900 to-violet-900 p-5 text-white shadow-lg sm:gap-7 sm:px-8">
      <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[36%] object-cover object-center [mask-image:linear-gradient(to_right,transparent,#000_45%)] md:block"/>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-300 to-indigo-600 shadow-lg sm:size-16"><Layers className="size-7 sm:size-9" aria-hidden="true"/></span>
      <div className="md:max-w-[55%]">
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-100">Model observability</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">AI Models</h1>
        <p className="mt-1 text-sm text-indigo-100 sm:text-base">Monitor your AI models, libraries, and runtime services.</p>
      </div>
    </header>

    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Model category">
        {categories.map(([id,label,Icon])=><button key={id} type="button" aria-pressed={category===id} onClick={()=>setCategory(id)} className={`${pill} border-transparent bg-charcoal-900/65 aria-pressed:bg-gradient-to-r aria-pressed:from-indigo-500 aria-pressed:to-violet-700 aria-pressed:text-white`}>
          <Icon size={16} aria-hidden="true"/>{label} ({id==="all" ? components.length : components.filter(item=>item.category===id).length})
        </button>)}
      </div>
      <div className="flex flex-wrap gap-2">
      <button type="button" className={`${pill} bg-charcoal-900/65 disabled:opacity-50`} disabled={!current} onClick={()=>setRevision(value=>value+1)}><RefreshCw size={16} aria-hidden="true"/>{current?"Refresh":"Checking…"}</button>
      </div>
    </div>

    {current?.error && <p role="alert" className="rounded-xl bg-rose-100 p-3 text-sm text-rose-900">{current.error}</p>}
    {cards.length===0 && <p className="rounded-2xl border border-indigo-300/40 bg-charcoal-900/70 p-5 text-sm text-steel-400">No models match these filters.</p>}
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 min-[1250px]:grid-cols-3" aria-busy={!current}>
      {cards.map(card=><ModelCard key={card.name} card={card} data={data} section={expanded?.name===card.name?expanded.section:""} onToggle={section=>
        setExpanded(current=>current?.name===card.name&&current.section===section?null:{name:card.name,section})}/>)}
    </div>
  </main>;
}

function ModelCard({card,data,section,onToggle}) {
  const {Icon}=card;
  const [status,tone]=card.status;
  return <article className="flex min-w-0 flex-col gap-3 rounded-[1.4rem] border border-white/65 bg-gradient-to-br from-charcoal-900 via-charcoal-900/85 to-violet-400/15 p-4 shadow-[0_8px_20px_rgba(57,61,151,0.14)]">
    <div className="flex items-start gap-3">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${card.tone}`}><Icon size={23} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-1.5">
          <h2 className="break-words text-base font-extrabold tracking-tight">{card.name}</h2>
          <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold ${badges[tone]}`}><span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true"/><span className="break-all">{status}</span></span>
        </div>
        <p className="mt-1 text-xs font-medium text-steel-400">{card.subtitle}</p>
      </div>
    </div>
    <p className="flex items-start gap-2 text-sm text-steel-400"><Layers className="mt-0.5 shrink-0" size={15} aria-hidden="true"/>{card.description}</p>
    <div className="mt-auto flex flex-wrap gap-2">
      <button type="button" aria-expanded={section==="details"} onClick={()=>onToggle("details")} className={`${pill} bg-charcoal-900/70`}><Eye size={15} aria-hidden="true"/> Details</button>
      <button type="button" aria-expanded={section==="settings"} onClick={()=>onToggle("settings")} className={`${pill} border-transparent bg-gradient-to-r from-indigo-500 to-violet-700 text-white`}><Settings size={15} aria-hidden="true"/> Configuration</button>
    </div>
    {section==="details" && <p className="break-words rounded-xl border border-indigo-300/30 bg-indigo-400/10 p-3 text-sm text-ink">
      <strong>Status:</strong> {status}{card.details?.(data) && <> · {card.details(data)}</>}
      <span className="mt-1 block">{card.setting}</span>
    </p>}
    {section==="settings" && <p className="break-words rounded-xl border border-indigo-300/30 bg-indigo-400/10 p-3 text-sm text-ink">{card.setting}</p>}
  </article>;
}
