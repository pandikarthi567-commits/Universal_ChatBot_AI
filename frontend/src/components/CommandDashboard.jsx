import {useEffect,useState} from 'react';
import {motion,useReducedMotion,AnimatePresence} from 'framer-motion';
import {
  MessagesSquare,
  Zap,
  Users,
  Layers,
  ArrowRight,
  Cloud,
  RefreshCw,
  Cpu,
  Database,
  Play,
  FolderKanban,
  Info,
  ShieldCheck,
  X
} from 'lucide-react';
import LandingCard from './reactbits/LandingCard';
import CountUp from './reactbits/CountUp';
import ConversationVolume from './ConversationVolume';
import {apiRequest} from '../api/httpClient';
import './CommandDashboard.css';

export function CommandHero({children,eyebrow='UNIVERSAL AI CHATBOT',title='Your AI Chatbot Command Center',subtitle='Monitor connected applications, conversations and platform activity.'}){
  const reduced=useReducedMotion();
  return (
    <LandingCard className="command-hero">
      <div className="command-hero-copy">
        <small>{eyebrow}</small>
        <h2>{title}</h2>
        <p>{subtitle}</p>
        <div className="command-actions">{children}</div>
      </div>
      <motion.img
        className="command-robot"
        src={`${import.meta.env.BASE_URL}dashboard-robot.webp`}
        alt="Universal AI Chatbot robot"
        animate={reduced?undefined:{y:[0,-5,0]}}
        transition={{duration:5,repeat:Infinity,ease:'easeInOut'}}
      />
    </LandingCard>
  );
}

function PanelTitle({Icon,title,children}){
  return (
    <div className="command-panel-title">
      <Icon size={19}/>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

function SystemStatus({revision}){
  const [health,setHealth]=useState(null);
  const [engine,setEngine]=useState(null);
  const [checkVersion,setCheckVersion]=useState(0);
  const [checking,setChecking]=useState(true);
  const [apiTiming,setApiTiming]=useState(null);

  useEffect(()=>{
    const controller=new AbortController();
    const options={silent:true,signal:controller.signal};
    function check(){
      apiRequest('/api/health', {...options,skipAuth:true}).then(({data,latencyMs})=>{
        if(!controller.signal.aborted) {
          setHealth(data ?? {status:'unreachable'});
          setApiTiming(data?.status==='ok' ? latencyMs : null);
        }
      }).catch(()=>{
        if(!controller.signal.aborted) {
          setHealth({status:'unreachable'});
          setApiTiming(null);
        }
      }).finally(()=>{
        if(!controller.signal.aborted) setChecking(false);
      });
      apiRequest('/api/auth/ai-diagnostics', options).then(({data})=>{
        if(!controller.signal.aborted) setEngine(data.llm?.ready === true ? 'Operational' : data.llm?.reachable ? 'Starting' : 'Unavailable');
      }).catch(()=>{
        if(!controller.signal.aborted) setEngine('Unknown');
      });
    }
    check();
    const timer=window.setInterval(check,30000);
    return ()=>{
      window.clearInterval(timer);
      controller.abort();
    };
  },[revision,checkVersion]);

  const database=typeof health?.database_ready === 'boolean'
    ? health.database_ready ? 'Operational' : 'Unavailable'
    : health ? 'Unknown' : 'Checking';
  const services=[
    [Cpu,'Local AI Engine',engine || 'Checking'],
    [Database,'Database (MongoDB)',database],
    [Cloud,'API Services',checking ? 'Checking' : health?.status === 'ok' ? 'Operational' : 'Unavailable']
  ];

  return <LandingCard className="command-panel command-system-status flex flex-col">
    <PanelTitle Icon={Cpu} title="AI System Status">
      <button type="button" disabled={checking} className="command-link rounded-md border border-indigo-300/50 px-2 py-1 disabled:opacity-60"
        onClick={()=>{setChecking(true);setCheckVersion(version=>version+1);}}><RefreshCw size={12} aria-hidden="true"/> Check API</button>
    </PanelTitle>
    <ul className="grid flex-1 content-center gap-1.5">
      {services.map(([Icon,label,status])=><li key={label} className="command-system-row flex min-w-0 items-center gap-1.5 px-2 py-1.5 sm:gap-2">
        <Icon size={19} className="shrink-0" aria-hidden="true"/>
        <span className="min-w-0 flex-1 font-semibold">{label}
          {label==="API Services" && !checking && apiTiming!=null && <small className="ml-1 whitespace-nowrap text-steel-400">· {Math.round(apiTiming)} ms</small>}
        </span>
        <span className="command-system-badge shrink-0 whitespace-nowrap" data-status={status}>{status}</span>
      </li>)}
    </ul>
  </LandingCard>;
}

function iconForMetric(label){
  if(label.includes('Conversation')) return MessagesSquare;
  if(label.includes('Message')) return Zap;
  if(label.includes('User') || label.includes('Account')) return Users;
  return Layers;
}

export default function CommandDashboard({overview,revision,refresh,onNavigate}){
  const [history,setHistory]=useState(null);
  const [historyError,setHistoryError]=useState(false);
  const [period,setPeriod]=useState(30);
  const [selectedDetail,setSelectedDetail]=useState(null);

  useEffect(()=>{
    let alive=true;
    setHistoryError(false);
    setHistory(null);
    apiRequest('/api/auth/global-chat-history?page=1',{silent:true}).then(historyResponse=>{
      if(!alive) return;
      if(historyResponse?.data){
        setHistory(historyResponse.data);
      }else{
        setHistoryError(true);
      }
    }).catch(()=>{
      if(alive) setHistoryError(true);
    });
    return()=>{alive=false;};
  },[revision]);

  const c=overview.counts;
  const usage=overview.usage||[];
  const projects=overview.projects||[];
  const messages=usage.reduce((n,u)=>n+(u.messages||0),0);
  const active=projects.filter(p=>p.is_active).length;
  const totalChats=c.Conversations ?? 0;
  const metrics=[
    [MessagesSquare,'Total Conversations',totalChats],
    [Zap,'Messages Processed',messages],
    [Users,'Active Users',c['Active users']],
    [Layers,'Projects',c.Applications]
  ];

  const ranked=projects
    .map(p=>({...p,questions:usage.find(u=>u._id===p.id)?.questions||0,messages:usage.find(u=>u._id===p.id)?.messages||0,last_activity:usage.find(u=>u._id===p.id)?.last_activity||null}))
    .sort((a,b)=>b.messages-a.messages);


  const now=new Date();
  const dailyCounts=new Map((overview.dailyMessages || []).map(day=>[day._id,day.messages]));
  const compare=(overview.dailyMessageDays || 30)>=period*2;
  const days=Array.from({length:period},(_,i)=>{
    const date=new Date(now);
    date.setUTCDate(now.getUTCDate()-period+1+i);
    const key=date.toISOString().slice(0,10);
    const label=date.toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
    date.setUTCDate(date.getUTCDate()-period);
    const previous=dailyCounts.get(date.toISOString().slice(0,10)) || 0;
    return {key,label,value:dailyCounts.get(key) || 0,previous};
  });
  const currentMessages=days.reduce((total,day)=>total+day.value,0);
  const priorMessages=days.reduce((total,day)=>total+day.previous,0);
  const messageChange=compare && priorMessages ? Math.round((currentMessages/priorMessages-1)*100) : null;

  const historyItems = history?.messages?.filter(m=>m.role==='user').slice(0,3) || [];
  const openDetail=(type,payload)=>setSelectedDetail({type,payload});
  const closeDetail=()=>setSelectedDetail(null);

  return (
    <section className="command-dashboard" aria-label="Platform dashboard">
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 md:grid-cols-4">
        {metrics.map(([Icon,label,value],i)=>(
          <LandingCard as="article" key={label} delay={i*.06} className={`command-stat tone-${i}`}>
            <span className="command-stat-icon"><Icon size={22}/></span>
            <div>
              <small>{label}</small>
              <div className="command-stat-value">
                <strong>{value==null?'—':<CountUp to={value}/>}</strong>
                {i===1 && messageChange!==null && <span className={`command-stat-change ${messageChange<0?'is-down':''}`}
                  title={`Compared with the previous ${period}-day period`}>{messageChange>0?'+':''}{messageChange}%</span>}
              </div>
            </div>
            <svg className="command-wave" viewBox="0 0 110 60" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 60 C28 39 49 56 70 34 S92 13 110 13 V60 Z" fill="currentColor" opacity=".25"/>
              <path d="M0 60 C28 39 49 56 70 34 S92 13 110 13" fill="none" stroke="currentColor" strokeWidth="1.1"/>
              <path d="M28 60 C55 58 71 40 94 39 S104 38 110 34 V60 Z" fill="currentColor" opacity=".18"/>
            </svg>
          </LandingCard>
        ))}
      </div>

      <div className="command-banner">
        <CommandHero title={<>Your AI <span>Chatbot</span> Command Center</>} subtitle="Build, manage, and scale intelligent conversations across your applications, users, and projects.">
          <button onClick={()=>onNavigate?.("projects")}><Play size={17}/> Browse Projects</button>
          <button onClick={()=>onNavigate?.("models")}><Layers size={17}/> AI Models</button>
        </CommandHero>
      </div>

      <div className="command-insights grid min-h-0 grid-cols-1 gap-3 md:grid-cols-2 min-[1101px]:grid-cols-[1.03fr_1.06fr_.92fr]">
        <ConversationVolume series={overview.dailyConversations} period={period} onPeriodChange={setPeriod} refresh={refresh} />

        <LandingCard className="command-panel command-health">
          <PanelTitle Icon={ShieldCheck} title="Project Availability">
            <Info size={16} aria-label="Availability is based on projects configured as active" role="img"/>
          </PanelTitle>
          <div className="command-availability">
            <div className="command-gauge" style={{'--ratio':`${projects.length?active/projects.length*100:0}%`}}>
              <div>
                <strong>{projects.length?Math.round(active/projects.length*100):0}%</strong>
                <small>{active} of {projects.length} active</small>
              </div>
            </div>
            <dl>
              <div><dt><Layers size={16}/> Total Projects</dt><dd>{projects.length}</dd></div>
              <div><dt><Zap size={16}/> Active Projects</dt><dd>{active}</dd></div>
              <div><dt><Layers size={16}/> Inactive Projects</dt><dd>{projects.length-active}</dd></div>
            </dl>
          </div>
        </LandingCard>

        <SystemStatus revision={revision}/>
      </div>

      <div className="command-bottom-grid grid grid-cols-1 gap-3 md:grid-cols-[1.16fr_1fr]">
        <LandingCard className="command-panel command-conversations-card">
          <PanelTitle Icon={MessagesSquare} title="Recent Conversations">
            <button className="command-link" onClick={()=>onNavigate?.('intelligence')}>View all <ArrowRight size={14}/></button>
          </PanelTitle>
          {historyError ? <p>History unavailable.</p> : !history ? <p>Loading…</p> : historyItems.length ? historyItems.map((m,i)=>(
            <button type="button" className="command-list-row command-list-button" key={m.id??i} onClick={()=>openDetail('history',m)}>
              <span className="command-list-icon"><MessagesSquare size={18}/></span>
              <div>
                <b>{m.project_name||`Project ${m.project_id}`}</b>
                <p>{m.content}</p>
              </div>
              <time>{new Date(m.created_at).toLocaleDateString()}</time>
            </button>
          )) : <p>No messages recorded.</p>}
        </LandingCard>

        <LandingCard className="command-panel command-project-list-card">
          <PanelTitle Icon={Layers} title="Projects">
            <button className="command-create" onClick={()=>onNavigate?.("projects")}>View Projects <ArrowRight size={14}/></button>
          </PanelTitle>
          {ranked.length ? ranked.slice(0,3).map(p=>(
            <button type="button" className="command-list-row command-list-button" key={p.id} onClick={()=>openDetail('project',p)}>
              <span className="command-list-icon"><Layers size={18}/></span>
              <div>
                <b>{p.name}</b>
                <p>{p.project_code} · <span className={p.is_active?'command-live':''}>{p.is_active?'Live':'Inactive'}</span></p>
              </div>
              <span className="command-meta">{p.messages} messages</span>
            </button>
          )) : <p>No projects registered.</p>}
        </LandingCard>
      </div>

      <AnimatePresence>
        {selectedDetail && (
          <motion.div className="command-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={closeDetail}>
            <motion.div className="command-modal" initial={{opacity:0,y:16,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:16,scale:.98}} transition={{duration:.2}} onClick={e=>e.stopPropagation()}>
              <div className="command-modal-top">
                <div className="command-modal-icon">{(() => {
                  const Icon = iconForMetric(selectedDetail.type==='project' ? 'Project' : selectedDetail.type==='user' || selectedDetail.type==='profile' ? 'User' : selectedDetail.type==='history' ? 'Conversation' : String(selectedDetail.payload?.label||''));
                  return <Icon size={18}/>;
                })()}</div>
                <div>
                  <h3>{`${selectedDetail.type.charAt(0).toUpperCase()+selectedDetail.type.slice(1)} details`}</h3>
                  <p>Expanded dashboard information</p>
                </div>
                <button className="command-modal-close" onClick={closeDetail} aria-label="Close details"><X size={16}/></button>
              </div>
              <div className="command-modal-body">
                {selectedDetail.type==='metric' && (
                  <div className="command-modal-grid">
                    <div><small>Metric</small><b>{selectedDetail.payload.label}</b></div>
                    <div><small>Value</small><b>{selectedDetail.payload.value ?? '—'}</b></div>
                  </div>
                )}
                {selectedDetail.type==='project' && selectedDetail.payload && (
                  <div className="command-modal-grid">
                    <div><small>Name</small><b>{selectedDetail.payload.name}</b></div>
                    <div><small>Code</small><b>{selectedDetail.payload.project_code}</b></div>
                    <div><small>Status</small><b>{selectedDetail.payload.is_active?'Active':'Inactive'}</b></div>
                    <div><small>Owner</small><b>{selectedDetail.payload.owner_user_id||'Unassigned'}</b></div>
                    <div><small>Questions</small><b>{selectedDetail.payload.questions}</b></div>
                    <div><small>Messages</small><b>{selectedDetail.payload.messages}</b></div>
                    <div><small>Created by</small><b>{selectedDetail.payload.created_by||'Unknown'}</b></div>
                    <div><small>Last chat</small><b>{selectedDetail.payload.last_activity?new Date(selectedDetail.payload.last_activity).toLocaleString():'None recorded'}</b></div>
                  </div>
                )}
                {selectedDetail.type==='history' && selectedDetail.payload && (
                  <div className="command-modal-grid command-modal-grid-wide">
                    <div><small>Project</small><b>{selectedDetail.payload.project_name || `Project ${selectedDetail.payload.project_id}`}</b></div>
                    <div><small>Role</small><b>{selectedDetail.payload.role}</b></div>
                    <div><small>Date</small><b>{selectedDetail.payload.created_at ? new Date(selectedDetail.payload.created_at).toLocaleString() : '—'}</b></div>
                    <div className="command-modal-span"><small>Message</small><b>{selectedDetail.payload.content}</b></div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
