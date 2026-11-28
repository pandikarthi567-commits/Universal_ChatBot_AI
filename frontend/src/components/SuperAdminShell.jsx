import ApprovalNotification from "./ApprovalNotification";
import { useRef, useState } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { BarChart3, Bot, BrainCircuit, Database, ExternalLink, FolderKanban, House, LogOut, Menu, MessagesSquare, Search, Settings, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./SuperAdminShell.css";

const swaggerUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "") + "/docs";

const platformItems = [
  { id: "users", label: "Dashboard", icon: House },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "models", label: "AI Models", icon: BrainCircuit },
  { id: "intelligence", label: "Conversations", icon: MessagesSquare },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "profile", label: "Settings", icon: Settings },
];

const applicationItems = [
  { id: "projects", label: "Applications", icon: FolderKanban },
  { id: "database", label: "Database Details", icon: Database },
  { id: "checker", label: "Chat workspace", icon: MessagesSquare },
  { id: "intelligence", label: "Conversations", icon: MessagesSquare },
  { id: "profile", label: "Settings", icon: Settings },
];

export default function WorkspaceShell({ activeView, onChangeView, onSectionSearch, hasDatabaseProjects, children }) {
  const { auth, logout, reconnecting } = useAuth();
  const isPlatform = auth?.role === "super_admin";
  const items = isPlatform ? platformItems : applicationItems.filter(item => item.id !== "database" || hasDatabaseProjects);
  const current = items.find(item => item.id === activeView) || items[0];
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef(null);
  const [search, setSearch] = useState("");
  const searchLabel = current.id === "intelligence" ? "Search messages or projects" :
    current.id === "models" ? "Search models, libraries, or status" : "";
  const searchWithinPage = Boolean(searchLabel);
  const query = search.trim().toLowerCase();
  const matches = query ? items.filter(item => item.label.toLowerCase().includes(query)) : [];

  function navigate(view) {
    setSearch("");
    if (menuOpen) closeMenu();
    onChangeView(view);
  }

  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  const username = auth?.username || "Workspace user";

  return (
    <div className="control-shell">
      <aside className="control-sidebar flex min-w-0 flex-col gap-3 min-[1025px]:gap-0" data-menu-open={menuOpen}
        onKeyDown={event=>{if(event.key==="Escape" && menuOpen) closeMenu();}}>
        <div className="control-sidebar-header">
        <div className="control-brand">
          <span className="control-logo"><Bot size={34} /></span>
          <strong>Universal<br />AI Chatbot</strong>
        </div>
          <button type="button" className="control-menu-toggle" ref={menuButton} aria-controls="workspace-navigation workspace-account-actions"
            aria-expanded={menuOpen} aria-label={menuOpen ? "Close workspace menu" : "Open workspace menu"}
            onClick={()=>menuOpen ? closeMenu() : setMenuOpen(true)}>
            {menuOpen ? <X size={20}/> : <Menu size={20}/>}
          </button>
        </div>
        <nav id="workspace-navigation" aria-label="Workspace navigation" className="control-workspace-navigation">
          <LayoutGroup id="workspace-navigation">
            {items.map(({ id, label, icon: Icon }) => (
              <motion.button
                key={id}
                type="button"
                className="control-nav-item"
                aria-current={current.id === id ? "page" : undefined}
                onClick={() => navigate(id)}
                whileTap={{ scale: 0.98 }}
              >
                {current.id === id && <motion.span layoutId="workspace-active" className="control-nav-active" />}
                <Icon size={21} aria-hidden="true" />
                <span>{label}</span>
              </motion.button>
            ))}
          </LayoutGroup>
        </nav>
        <div id="workspace-account-actions" className="control-workspace-account min-w-0 gap-2">
          <button type="button" className="control-nav-item control-sidebar-account min-w-0" onClick={() => navigate("profile")} aria-label={`Open profile settings for ${username}`}>
            <span className="control-avatar" aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0">
              <span className="block truncate">{username}</span>
              <small className="block font-normal text-indigo-100">{isPlatform ? "Super administrator" : "Application workspace"}</small>
            </span>
          </button>
          <button type="button" className="control-nav-item control-sidebar-signout" onClick={logout}><LogOut size={19} /> Sign out</button>
        </div>
      </aside>
      <div className="control-main">
        <header className="control-topbar">
          <div className="control-heading"><strong>{current.label}</strong><span>Universal AI Chatbot Control Center</span></div>
          <form className="control-search" role="search" onSubmit={event => {
            event.preventDefault();
            if (searchWithinPage) onSectionSearch(query);
            else if (matches.length) navigate(matches[0].id);
          }} onKeyDown={event => {
            if (event.key === "Escape") {
              setSearch("");
              if (searchWithinPage) onSectionSearch("");
            }
          }}>
            <Search size={17} aria-hidden="true" />
            <input type="search" maxLength={120} aria-label={searchLabel || "Find a workspace section"}
              placeholder={searchLabel ? `${searchLabel}…` : "Search workspace sections…"} value={search} onChange={event => {
                setSearch(event.target.value);
                if (searchWithinPage) onSectionSearch(event.target.value.trim());
              }} />
            {query && !searchWithinPage && <div className="control-search-results">
              {matches.length ? matches.map(({ id, label, icon: Icon }) =>
                <button key={id} type="button" onClick={() => navigate(id)}><Icon size={16} />{label}</button>
              ) : <p>No matching sections</p>}
            </div>}
          </form>
          {isPlatform && <ApprovalNotification onOpen={()=>{
            navigate("projects");
            window.dispatchEvent(new Event("approvals:open"));
          }}/>}
          <a href={swaggerUrl} target="_blank" rel="noopener noreferrer"
            aria-label="Open Swagger API in a new tab" title="Open Swagger API"
            className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-indigo-300/55 bg-charcoal-900 px-2.5 text-sm font-semibold text-ink hover:bg-indigo-400/10 focus-visible:outline focus-visible:outline-indigo-500">
            <ExternalLink size={16} aria-hidden="true"/>
            <span className="hidden lg:inline">Swagger API</span>
          </a>
        </header>
        <div role="status" aria-live="polite" className={reconnecting?"border-b border-indigo-300/40 bg-indigo-400/10 px-4 py-2 text-sm text-ink":"sr-only"}>
          {reconnecting ? "Reconnecting to the server… Your session is retained." : ""}
        </div>
        {children}
      </div>
    </div>
  );
}
