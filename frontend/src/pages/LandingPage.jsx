import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUp, Boxes, Braces, ChevronDown, Database, FileText, LockKeyhole, MessageCircle, Pause, Play, Sparkles } from "lucide-react";
import "./LandingPage.css";
import LandingCard from "../components/reactbits/LandingCard";
import PlatformOverview from "./PlatformOverview";

const sources = [
  { id: "database", label: "Database", Icon: Database, color: "#8DB9F0", detail: "Query an approved SQL or MongoDB data source when the application has database access configured." },
  { id: "api", label: "API", Icon: Braces, color: "#E9E8F8", detail: "Use a registered API endpoint to retrieve relevant information for the application." },
  { id: "text", label: "Project text", Icon: FileText, color: "#F5B69E", detail: "Use the application’s registered knowledge text for questions the material can answer." },
];

const details = [
  { title: "Registered applications", detail: "Administrators register applications and configure the sources each application can use.", Icon: Boxes, color: "#8DB9F0" },
  { title: "NLP and language model", detail: "Natural language processing interprets the request. A language model can help present the answer using the information retrieved.", Icon: Sparkles, color: "#E9E8F8" },
  { title: "Project access", detail: "Users sign in to work with the application they are authorized to access.", Icon: LockKeyhole, color: "#F5B69E" },
];

const steps = [
  { title: "Register", caption: "Connect the application", detail: "An administrator registers the inventory application and configures its approved database.", display: "Inventory application", Icon: Boxes },
  { title: "Ask", caption: "Ask in everyday language", detail: "A signed-in user submits an inventory question in the project chat.", display: "How many products are in stock?", Icon: MessageCircle },
  { title: "Interpret", caption: "Understand the request", detail: "NLP identifies that the user is asking for a count of products currently in stock.", display: "Count products in stock", Icon: Braces },
  { title: "Retrieve", caption: "Find the project data", detail: "In this example, the chatbot queries the configured database. Other projects can use a registered API or saved project text.", display: "Database result · 12", Icon: Database },
  { title: "Answer", caption: "Present the result", detail: "The chatbot returns the project’s result. A language model can help phrase the answer when needed.", display: "There are 12 products in stock.", source: "Database", Icon: Sparkles },
];

function ProjectDetails({ reduced }) {
  return (
    <section id="project-details" className="project-workflow project-details" aria-labelledby="project-details-title">
      <h2 id="project-details-title">Project details</h2>
      <div className="project-steps">
        {details.map(({ title, detail, Icon, color }, index) => (
          <LandingCard as="article" key={title} className="project-feature-card" style={{ "--card-accent": color }}
            initial={reduced ? false : { opacity: 0, y: 42, rotate: index === 1 ? 0 : index - 1.5 }}
            whileInView={{ opacity: 1, y: 0, rotate: 0 }} viewport={{ once: true, amount: .18 }}
            whileHover={reduced ? undefined : { y: -8 }}
            transition={{ duration: reduced ? 0 : .45, delay: reduced ? 0 : index * .09 }}>
            <span className="project-feature-icon"><Icon size={24} aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{detail}</p>
          </LandingCard>
        ))}
      </div>
    </section>
  );
}

function WorkflowDemo({ reduced }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const started = useRef(false);
  const step = steps[index];
  const Icon = step.Icon;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index === steps.length - 1) setPlaying(false);
      else setIndex(index + 1);
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [index, playing]);

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (index === steps.length - 1) setIndex(0);
    setPlaying(true);
  }

  return (
    <section className="project-workflow" id="how-it-works" aria-labelledby="project-workflow-title">
      <div className="project-workflow-heading">
        <div><h2 id="project-workflow-title">How it works</h2><p>Follow an example inventory question from registration to answer.</p></div>
        <button type="button" className="project-signin" onClick={togglePlayback}>
          {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause demo" : "Play demo"}
        </button>
      </div>
      <LandingCard className="project-flow"
        onViewportEnter={() => {
          if (!started.current && !reduced) setPlaying(true);
          started.current = true;
        }}
        onViewportLeave={() => setPlaying(false)}
        initial={reduced ? false : { opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }} viewport={{ amount: .35 }}>
        <div className="project-flow-controls" role="group" aria-label="Workflow steps">
          {steps.map(({ title, Icon: StepIcon }, position) => (
            <button type="button" key={title} aria-pressed={position === index} onClick={() => {
              setPlaying(false);
              setIndex(position);
            }}>
              <StepIcon size={19} aria-hidden="true" /> {title}
            </button>
          ))}
        </div>
        <div className="project-flow-progress" aria-hidden="true">
          <motion.span initial={false} animate={{ width: ((index + 1) / steps.length * 100) + "%" }}
            transition={{ duration: reduced ? 0 : .42 }} />
        </div>
        <div className="project-flow-scene" aria-live={playing ? "off" : "polite"}>
          <AnimatePresence initial={false} mode="wait">
            <motion.div key={step.title} className="project-flow-content"
              initial={reduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: reduced ? 0 : .25 }}>
              <div><h3>{step.caption}</h3><p>{step.detail}</p></div>
              <LandingCard className="project-flow-message" initial={reduced ? false : { scale: .94 }}
                animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 190, damping: 18 }}>
                <Icon size={23} aria-hidden="true" />
                <span>{step.display}{step.source && <small>Source: {step.source}</small>}</span>
              </LandingCard>
            </motion.div>
          </AnimatePresence>
        </div>
      </LandingCard>
    </section>
  );
}

function ProjectFooter({ onSignIn, onDashboard, reduced }) {
  return (
    <footer className="project-footer">
      <LandingCard className="project-footer-content"
        initial={reduced ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .2 }}>
        <div>
          <a href="#project-top" className="project-brand"><span><Sparkles size={19} /></span> Universal Chatbot</a>
          <p>Chat with the approved data sources for your application.</p>
        </div>
        <nav aria-label="Footer navigation">
          <a href="#project-details">Project details</a>
          <a href="#how-it-works">How it works</a>
          <a href="#project-top">Back to top <ArrowUp size={14} aria-hidden="true" /></a>
        </nav>
        {!onDashboard && <button type="button" className="project-signin" onClick={onSignIn}>
          Sign in <ArrowRight size={16} aria-hidden="true" />
        </button>}
      </LandingCard>
    </footer>
  );
}

function SourceTile({ source, index, active, progress, reduced }) {
  const { Icon } = source;
  const x = useTransform(progress, [0, 0.7, 1], [0, (index - 1) * 32, (index - 1) * 20]);
  const y = useTransform(progress, [0, 0.7, 1], [0, (index - 1) * 31, (index - 1) * 24]);
  const rotate = useTransform(progress, [0, 0.7, 1], [0, (index - 1) * 12, (index - 1) * 7]);
  return (
    <motion.div className="project-tile-position" style={reduced ? undefined : { x, y, rotate }}>
      <LandingCard className="project-tile" style={{ "--tile-color": source.color }}
        initial={reduced ? false : { opacity: 0, y: -78, scale: .85 }}
        animate={{ opacity: active ? 1 : .72, y: active && !reduced ? -9 : 0, scale: active && !reduced ? 1.06 : 1 }}
        transition={{ type: "spring", stiffness: 126, damping: 15, delay: reduced ? 0 : index * .08 }}>
        <Icon size={28} strokeWidth={1.55} />
      </LandingCard>
    </motion.div>
  );
}

function ProfileActions({ actions, reduced, onSelect }) {
  const isPresent = useIsPresent();
  return (
    <motion.div id="landing-account-actions" className="project-account-actions" aria-hidden={!isPresent}
      initial={reduced ? false : { opacity: 0, y: -8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? undefined : { opacity: 0, y: -5, scale: 0.98 }}
      transition={{ duration: reduced ? 0 : 0.2 }}>
      {actions.map(([label, action], index) => (
        <motion.button key={label} type="button" disabled={!isPresent}
          initial={reduced ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.16, delay: reduced ? 0 : index * 0.045 }}
          onClick={() => onSelect(action)}>{label}</motion.button>
      ))}
    </motion.div>
  );
}

function AccountDropdown({ onDashboard, onProfile, onLogout, reduced }) {
  const [open, setOpen] = useState(false);
  const dropdown = useRef(null);
  const trigger = useRef(null);
  const actions = [["Profile", onProfile], ["Dashboard", onDashboard], ["Logout", onLogout]];

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (!dropdown.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  return (
    <div className="project-account" ref={dropdown}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} type="button" className="project-signin project-profile-trigger" aria-expanded={open}
        aria-controls={open ? "landing-account-actions" : undefined} onClick={() => setOpen(value => !value)}>
        Profile <ChevronDown size={16} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && <ProfileActions actions={actions} reduced={reduced} onSelect={action => {
          trigger.current?.focus();
          setOpen(false);
          action();
        }} />}
      </AnimatePresence>
    </div>
  );
}

export default function LandingPage({ onSignIn, onDashboard, onProfile, onLogout, entryStatus }) {
  const [activeId, setActiveId] = useState(sources[0].id);
  const active = sources.find(source => source.id === activeId);
  const reduced = useReducedMotion();
  const hero = useRef(null);
  const { scrollYProgress } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const progress = useSpring(scrollYProgress, { stiffness: 92, damping: 24 });

  return (
    <div className="project-landing" id="project-top">
      <header className="project-topbar">
        <a href="#project-top" className="project-brand"><span><Sparkles size={19} /></span> Universal Chatbot</a>
        <nav aria-label="Project navigation">
          <a className="project-nav-link" href="#project-details">Project details</a>
          <a className="project-nav-link" href="#how-it-works">How it works</a>
          <a className="project-nav-link" href="#platform-architecture">Architecture</a>
          <a className="project-nav-link" href="#next-steps">Next steps</a>
          {onDashboard ? (
            <AccountDropdown onDashboard={onDashboard} onProfile={onProfile} onLogout={onLogout} reduced={reduced} />
          ) : (
            <button className="project-signin" type="button" onClick={onSignIn}>Sign in <ArrowRight size={16} aria-hidden="true" /></button>
          )}
        </nav>
      </header>
      {entryStatus && <p role="status" className="mx-auto max-w-screen-xl px-6 text-right text-sm">{entryStatus}</p>}

      <main>
        <section ref={hero} className="project-hero">
          <motion.div className="project-intro" initial={reduced ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration: .72, ease: [0.22, 1, 0.36, 1] }}>
            <p className="project-eyebrow"><span /> Project overview</p>
            <h1>Universal<br /><em>Chatbot</em></h1>
            <p className="project-description">Ask questions about a registered application. The chatbot combines natural language processing and a language model with the project’s approved data sources.</p>
            <a className="project-explore" href="#how-it-works">Explore the workflow <ArrowDown size={17} /></a>
          </motion.div>

          <LandingCard className="project-demo" style={{ "--source-color": active.color }}>
            <div className="project-stage" aria-hidden="true">
              <div className="project-light" />
              <div className="project-orbit project-orbit-outer" />
              <div className="project-orbit project-orbit-inner"><span /></div>
              <div className="project-core"><MessageCircle size={56} strokeWidth={1.35} /><Sparkles className="project-core-spark" size={24} /></div>
              <div className="project-tiles">
                {sources.map((source, index) => <SourceTile key={source.id} source={source} index={index} active={activeId === source.id} progress={progress} reduced={reduced} />)}
              </div>
            </div>
            <div className="project-source-panel">
              <h2>Project data sources</h2>
              <div className="project-source-options" role="group" aria-label="Explore project data sources">
                {sources.map(({ id, label, Icon }) => (
                  <button key={id} type="button" aria-pressed={activeId === id} onClick={() => setActiveId(id)}>
                    <Icon size={16} aria-hidden="true" /> {label}
                  </button>
                ))}
              </div>
              <div className="project-source-detail" aria-live="polite" aria-atomic="true">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.p key={activeId} initial={{ opacity: 0, y: reduced ? 0 : 7 }}
                    animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -7 }}
                    transition={{ duration: reduced ? 0 : .24 }}>{active.detail}</motion.p>
                </AnimatePresence>
              </div>
            </div>
          </LandingCard>
        </section>

        <ProjectDetails reduced={reduced} />
        <WorkflowDemo reduced={reduced} />
        <PlatformOverview />
      </main>
      <ProjectFooter onSignIn={onSignIn} onDashboard={onDashboard} reduced={reduced} />
    </div>
  );
}



