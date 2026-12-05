import { useWorkspaceRefresh } from "../context/WorkspaceRefresh";
import StudioLoader from "../components/StudioLoader";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bot, Braces, Download, ChevronRight, Layers, LayoutGrid, MessageSquare, Plus, Send, User, Zap } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { streamQuestion } from "../api/chatApi";
import { exportAnswer } from "../components/downloadArtifact";
import { printAnswer } from "../components/printAnswer";
import { listChatProjects } from "../api/projectsApi";

const prompts = [
  { label: "Count products", question: "How many products?" },
  { label: "Check stock in Tanglish", question: "Product A stock irukka?" },
  { label: "Search project help", question: "How do I reset my password?" },
];
const sourceNames = {
  database: "Database", application_api: "Application API", project_context: "Project knowledge",
  openai_image: "OpenAI image generation",
  general_ai: "OpenAI · general knowledge", database_empty: "Database · no matching records",
  database_error: "Database unavailable",
};

const pdfOnly = /^(?:pdf(?:\s+format)?(?:\s+(?:generate\s+)?(?:pannu(?:nga)?|venum|vendum|வேண்டும்))?|(?:generate|create|export|download|save)(?:\s+(?:the|a))?\s+pdf)[.!?]?$/iu;

function requestsPdf(question) {
  const text = question.trim();
  return pdfOnly.test(text) ||
    /\b(?:as|in|into)\s+(?:a\s+)?pdf\b(?!\s+(?:file\s+)?(?:on|from)\b)/iu.test(text) ||
    /\b(?:generate|create|export|download|save|provide|give me|send me)\s+(?:the answer as\s+)?(?:a\s+)?pdf\b/iu.test(text) ||
    /\bpdf(?:\s+format)?\s*(?:-\s*)?(?:la\s+)?(?:venum|vendum|kudunga|kodunga|(?:generate\s+)?pannu(?:nga)?|வேண்டும்|கொடுங்கள்)/iu.test(text);
}

function newSessionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default function ApiCheckingPage({ initialProjectId }) {
  const { revision: pageRevision } = useWorkspaceRefresh();
  const [projectId, setProjectId] = useState(initialProjectId ? String(initialProjectId) : "");
  const [projects, setProjects] = useState([]);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(newSessionId);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState("");
  const [sentQuestion, setSentQuestion] = useState("");
  const inFlight = useRef(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  const [loadState, setLoadState] = useState("loading");
  const [error, setError] = useState("");
  const [showInspector, setShowInspector] = useState(false);
  const [quickPanel,setQuickPanel]=useState("");
  const listedProjects = useRef(false);
  const log=useRef(null);
  const composer = useRef(null);

  useEffect(() => {
    let current = true;
    setError("");
    listChatProjects().then(({ data }) => {
      if (!current) return;
      const initialLoad = !listedProjects.current;
      listedProjects.current = true;
      setProjects(data);
      setProjectId(previous => data.some(project => String(project.id) === previous) ? previous :
        initialLoad ? String(data[0]?.id ?? "") : "");
      setLoadState("ready");
    }).catch(failure => {
      if (current) {
        setError(failure.message || "Could not load applications.");
        setLoadState("error");
      }
    });
    return () => { current = false; };
  }, [pageRevision]);

  useEffect(() => {
    if(log.current) log.current.scrollTop=log.current.scrollHeight;
  }, [messages, pending, draft]);

  const project = projects.find(item => String(item.id) === projectId);
  const latest = messages.at(-1);

  function newConversation() {
    setMessages([]);
    setQuestion("");
    setSessionId(newSessionId());
    setError("");
    setShowInspector(false);
    setQuickPanel("");
  }

  function savePdf({text,response}) {
    try {
      printAnswer({
        question:text,answer:response.data.answer,project:project?.name,
        source:sourceNames[response.data.source],
      });
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    }
  }

  async function submit(event) {
    event.preventDefault();
    const mode = event.nativeEvent.submitter?.value === 'image' ? 'image' : 'text';
    const text = question.trim();
    if (!project || !text || pending) return;
    if (mode === 'text' && pdfOnly.test(text)) {
      const answered=messages.findLast(message=>message.response.data?.answer);
      if (!answered) {
        setError("Ask a question first, then type PDF to export its answer.");
      } else {
        setError("");
        if (savePdf(answered)) setQuestion("");
      }
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setDraft("");
    setSentQuestion(text);
    setPending(true);
    setError("");
    setQuestion("");
    try {
      const response = await streamQuestion({
        sessionId, question: text, mode, projectId: project.id, projectCode: project.project_code,
        signal: controller.signal, onToken: token => setDraft(previous => previous + token),
      });
      setMessages(previous => [...previous, { id: newSessionId(), text, response }]);
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure.message || "Could not send the message.");
      setQuestion(text);
    } finally {
      inFlight.current = null;
      setDraft("");
      setPending(false);
    }
  }

  const panel="rounded-[1.35rem] border border-white/70 bg-charcoal-900/75 shadow-[0_8px_22px_rgba(67,66,149,.14)]";
  const mainAction="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-700 px-4 py-2.5 text-sm font-bold text-white shadow-md disabled:cursor-not-allowed disabled:opacity-50";
  const canStart=Boolean(project) && !pending && Boolean(messages.length || question.trim());

  return (
    <main className="control-content space-y-4 sm:space-y-5">
      <header className="relative isolate flex min-h-36 items-center overflow-hidden rounded-[1.65rem] border border-white/55 bg-gradient-to-br from-charcoal-900 via-indigo-400/15 to-violet-500/30 px-5 py-6 sm:px-9">
        <div className="pointer-events-none absolute -bottom-16 -left-[8%] -z-10 h-28 w-[120%] -rotate-3 rounded-[50%] bg-gradient-to-r from-indigo-300/25 via-blue-500/35 to-violet-500/35" aria-hidden="true"/>
        <img src={`${import.meta.env.BASE_URL}dashboard-robot.webp`} alt="" className="pointer-events-none absolute inset-y-0 right-3 -z-10 hidden h-full w-[38%] object-contain object-right [mask-image:radial-gradient(ellipse_at_center,#000_43%,transparent_76%)] md:block"/>
        <div className="min-w-0 md:max-w-[62%]">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl xl:text-5xl">Chat <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Workspace</span></h1>
          <p className="mt-2 text-sm text-steel-400 sm:text-base">Choose an application and ask a question about its data or documentation.</p>
        </div>
      </header>

      <div className="grid items-start gap-4 min-[1050px]:grid-cols-[minmax(225px,1fr)_minmax(0,2.8fr)]">
        <aside aria-label="Chat application and tools" className="grid min-w-0 gap-4 sm:grid-cols-2 min-[1050px]:grid-cols-1">
          <section className={`${panel} p-4`}>
            <label htmlFor="chat-application" className="mb-3 flex items-center gap-2.5 text-base font-extrabold"><span className="grid size-9 place-items-center rounded-xl bg-indigo-500 text-white"><Layers size={19}/></span> Select Application</label>
            <select id="chat-application" value={projectId} disabled={pending || loadState !== "ready" || !projects.length} className="min-h-11 w-full rounded-xl border border-indigo-300/60 bg-charcoal-900 px-3 text-sm font-semibold shadow-sm"
              onChange={event => { setProjectId(event.target.value); newConversation(); }}>
              {!projectId && <option value="">{loadState === "loading" ? "Loading applications…" : projects.length ? "Select an application" : "No application available"}</option>}
              {projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </section>
          <section className={`${panel} p-4`}>
            <h2 className="mb-3 flex items-center gap-2.5 text-base font-extrabold"><span className="grid size-9 place-items-center rounded-xl bg-indigo-200 text-indigo-800"><Zap size={19}/></span> Quick Actions</h2>
            <div className="grid gap-2">
              {[
                ["new","New Conversation",Plus,!canStart,newConversation],
                ["history","View Conversations",MessageSquare,false,()=>setQuickPanel(value=>value==="history"?"":"history")],
                ["details","Application Details",LayoutGrid,false,()=>setQuickPanel(value=>value==="details"?"":"details")],
              ].map(([id,label,Icon,disabled,action])=><button key={id} type="button" disabled={disabled} onClick={action}
                aria-expanded={id==="new"?undefined:quickPanel===id} className="flex w-full items-center gap-2 rounded-xl border border-indigo-300/25 bg-indigo-400/10 px-2.5 py-2 text-left text-sm font-bold hover:bg-indigo-400/20 disabled:opacity-55">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-200 text-indigo-800"><Icon size={17}/></span><span className="flex-1">{label}</span><ChevronRight size={16} aria-hidden="true"/>
              </button>)}
            </div>
            {quickPanel==="history" && <div className="mt-3 rounded-xl border border-indigo-300/30 p-3 text-sm">
              <h3 className="mb-1 font-bold">Current conversation</h3>
              {messages.length ? <ol className="grid max-h-48 gap-2 overflow-auto">{messages.map(({id,text})=><li key={id}><button type="button" className="line-clamp-2 text-left underline decoration-indigo-300 underline-offset-2" onClick={()=>document.getElementById(`chat-message-${id}`)?.scrollIntoView({block:"nearest"})}>{text}</button></li>)}</ol> : <p className="text-steel-400">No messages in this conversation yet.</p>}
            </div>}
            {quickPanel==="details" && <div className="mt-3 rounded-xl border border-indigo-300/30 p-3 text-sm">
              {project ? <><h3 className="break-words font-bold">{project.name}</h3><p className="mt-1 break-words text-steel-400">{project.project_code} · {project.db_access_enabled?"Database enabled":"API and project text"}</p></> : <p className="text-steel-400">No active application selected.</p>}
            </div>}
            {latest && <button type="button" className="studio-secondary mt-3 w-full" aria-expanded={showInspector}
              onClick={() => setShowInspector(value => !value)}><Braces size={16} /> {showInspector ? "Hide API response" : "Inspect API response"}</button>}
          </section>
        </aside>

        <section className={`${panel} overflow-hidden`} aria-label="Conversation">
          <div className="flex flex-wrap items-center gap-3 border-b border-indigo-300/30 bg-indigo-400/10 px-4 py-3 sm:px-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-200 text-indigo-800"><Bot size={22} /></div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-lg font-extrabold">Project Assistant</h2>
              {project && <p className="truncate text-xs text-steel-400">{project.name} · {project.project_code}</p>}
            </div>
            <button type="button" className={mainAction} disabled={!canStart} onClick={newConversation}><Plus size={17}/> New Chat</button>
          </div>
          <div ref={log} role="log" aria-label="Chat messages" className="relative isolate min-h-[18rem] max-h-[52vh] space-y-5 overflow-y-auto px-4 py-5 sm:min-h-[21rem] sm:px-7">
            {loadState === "loading" && <div className="py-8"><StudioLoader label="Loading applications" /></div>}
            {loadState !== "loading" && !messages.length && !pending && (
              <div className="mx-auto grid max-w-xl justify-items-center gap-3 py-8 text-center sm:py-14">
                <span className="relative mb-3 grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-700 text-white shadow-lg" aria-hidden="true"><MessageSquare size={32}/><MessageSquare size={30} className="absolute -bottom-3 -right-3 rounded-lg bg-indigo-200 p-1 text-indigo-700"/></span>
                <h3 className="font-display text-xl font-extrabold">{loadState === "ready" && !project ? "No Active Application" : loadState === "error" ? "Applications unavailable" : "Start a conversation"}</h3>
                {!project && loadState === "ready" && <p className="text-sm text-steel-400">Contact your administrator to assign an active application to your account.</p>}
                {project && <div className="flex flex-wrap justify-center gap-2">
                  {prompts.filter((_, index) => project.db_access_enabled ? index < 2 : index === 2).map(prompt => (
                    <button type="button" key={prompt.label} className="studio-secondary text-xs"
                      onClick={() => { setQuestion(prompt.question); composer.current?.focus(); }}>{prompt.label}<ArrowRight size={14} /></button>
                  ))}
                </div>}
              </div>
            )}
            {messages.map(({ id, text, response }) => (
              <motion.div key={id} id={`chat-message-${id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                <div className="flex items-start justify-end gap-2">
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-[#e8eafd] px-4 py-2.5 text-sm text-ink">{text}</p>
                  <span className="rounded-full bg-indigo-50 p-2 text-coral-500"><User size={16} /></span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="rounded-full bg-teal-50 p-2 text-teal-800"><Bot size={16} /></span>
                  <div className="min-w-0 rounded-2xl rounded-tl-sm border border-charcoal-750 bg-charcoal-950 px-4 py-3 text-sm">
                    <p className="whitespace-pre-wrap break-words">{response.data?.answer || "The API returned no answer."}</p>
                    {response.data?.image?.base64 && <div className="mt-3 space-y-2">
                      <img className="max-h-96 max-w-full rounded-xl" alt={text}
                        src={'data:' + response.data.image.media_type + ';base64,' + response.data.image.base64} />
                      <a className="studio-secondary text-xs" download="generated-image.png"
                        href={'data:' + response.data.image.media_type + ';base64,' + response.data.image.base64}>
                        <Download size={14} aria-hidden="true" /> Download image
                      </a>
                    </div>}
                    {sourceNames[response.data?.source] && <p className="mt-2 text-xs font-semibold text-steel-400">
                      {sourceNames[response.data.source]}
                    </p>}
                    {response.data?.answer && <label className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <Download size={14} aria-hidden="true"/> Export answer
                      <select className="rounded-lg border border-indigo-300/60 bg-charcoal-900 px-2 py-1 text-xs" value="" onChange={event=>{
                        const format=event.target.value;
                        if (!format) return;
                        if (format==="pdf") {
                          savePdf({text,response});
                          return;
                        }
                        try {
                          exportAnswer(format,{
                            question:text,answer:response.data.answer,project:project?.name,
                            source:sourceNames[response.data.source],records:response.data.projectData?.records,
                          });
                        } catch (failure) {
                          setError(failure.message);
                        }
                      }}>
                        <option value="">Choose format</option>
                        <option value="pdf">PDF</option>
                        <option value="txt">Plain text</option>
                        <option value="md">Markdown</option>
                        <option value="json">JSON</option>
                        {!!response.data.projectData?.records?.length && <option value="csv">CSV records</option>}
                      </select>
                    </label>}
                    {response.data?.answer && requestsPdf(text) && <button type="button"
                      className="studio-secondary mt-3 text-xs" onClick={()=>savePdf({text,response})}>
                      <Download size={14} aria-hidden="true"/> Save as PDF
                    </button>}
                  </div>
                </div>
              </motion.div>
            ))}
            <AnimatePresence>
              {pending && <motion.div key="draft" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="rounded-xl border border-charcoal-750 bg-charcoal-950 p-4 text-sm">
                <p className="mb-3 break-words font-semibold text-coral-300">{sentQuestion}</p>
                {draft ? <p className="whitespace-pre-wrap break-words">{draft}</p> :
                  <StudioLoader label="Preparing your answer" />}
              </motion.div>}
            </AnimatePresence>

          </div>
          {showInspector && latest && (
            <pre className="max-h-64 overflow-auto border-t border-charcoal-750 bg-charcoal-950 p-5 text-xs text-steel-200">
              {JSON.stringify({ status: latest.response.status, latency_ms: latest.response.latencyMs, response: latest.response.data }, (key, value) => key === 'base64' ? undefined : value, 2)}
            </pre>
          )}
          <form onSubmit={submit} className="space-y-2 border-t border-indigo-300/30 bg-charcoal-900/60 p-4 sm:p-5">
            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            <label className="sr-only" htmlFor="chat-question">Question</label>
            <div className="flex flex-wrap items-end gap-2">
              <textarea id="chat-question" ref={composer} className="min-w-0 flex-1 resize-y rounded-xl border border-indigo-300/70 bg-charcoal-900 px-3 py-2 text-sm shadow-sm focus-visible:outline focus-visible:outline-indigo-500" rows={2} maxLength={2000}
                placeholder="Ask in English, Tamil, or Tanglish" value={question} disabled={!project || pending}
                onChange={event => setQuestion(event.target.value)} />
              <button type="submit" value="text" className={mainAction} disabled={!project || pending || !question.trim()}><Send size={16} /> Send</button>
              <button type="submit" value="image" className="studio-secondary"
                disabled={!project || pending || !question.trim()}>Generate Image</button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
