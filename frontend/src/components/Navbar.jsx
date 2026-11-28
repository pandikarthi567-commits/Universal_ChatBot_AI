import { LayoutGroup, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Activity, Bot, FolderKanban, LogOut, MessagesSquare, Users, UserCircle } from "lucide-react";
import { checkHealth } from "../api/chatApi";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ activeView, onChangeView }) {
  const { auth, logout } = useAuth();
  const [health, setHealth] = useState(null);
  useEffect(() => {
    let active = true;
    async function check() {
      const ok = await checkHealth().then(() => true, () => false);
      if (active) setHealth(ok);
    }
    check();
    const timer = setInterval(check, 20000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const tabs = auth?.role === 'super_admin' ? [
    {id:'users',label:'Dashboard',icon:Users},{id:'intelligence',label:'AI & history',icon:Activity},{id:'profile',label:'My profile',icon:UserCircle}
  ] : [{id:'projects',label:'Applications',icon:FolderKanban},{id:'checker',label:'Chat workspace',icon:MessagesSquare},{id:'profile',label:'My profile',icon:UserCircle}];
  return (
    <motion.header initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="studio-nav sticky top-0 z-30 border-b border-charcoal-750 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-coral-500"><Bot size={22} /></span>
          <div>
            <div className="font-display text-sm font-extrabold">Universal Chatbot</div>
            <div className="flex items-center gap-1.5 text-xs text-steel-400">
              <span className={`h-2 w-2 rounded-full ${health === null ? "bg-amber-500" : health ? "bg-teal-600" : "bg-rose-600"}`} />
              {health === null ? "Checking API" : health ? "API online" : "API offline"}
            </div>
          </div>
        </div>
        <nav aria-label="Workspace" className="order-3 flex w-full flex-wrap gap-1 rounded-xl bg-charcoal-850 p-1 sm:order-none sm:w-auto">
          <LayoutGroup id="workspace-nav">{tabs.map(({ id, label, icon: Icon }) => (
            <motion.button whileTap={{ scale: 0.98 }} key={id} type="button" aria-current={activeView === id ? "page" : undefined} onClick={() => onChangeView(id)}
              className={`relative isolate flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${activeView === id ? "text-coral-300" : "text-steel-300"}`}>
              {activeView === id && <motion.span layoutId="selected-destination"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-lg bg-charcoal-900 shadow-sm" />}
              <Icon size={16} />{label}
            </motion.button>
          ))}</LayoutGroup>
        </nav>
        <div className="flex items-center gap-2">
          {auth?.role === "super_admin" && <a href={`${import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || ""}/docs`} target="_blank" rel="noreferrer"
            className="studio-secondary hidden sm:inline-flex"><Activity size={15} /> API docs</a>}
          <button className="studio-secondary" onClick={logout}><LogOut size={15} /> Sign out</button>
        </div>
      </div>
    </motion.header>
  );
}
