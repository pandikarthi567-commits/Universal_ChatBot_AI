import { listProjects } from "./api/projectsApi";
import DatabaseDetails from "./pages/DatabaseDetails";
import WorkspaceShell from "./components/SuperAdminShell";
import Conversations from "./pages/Conversations";
import SystemIntelligence from "./pages/SystemIntelligence";
import AccountWorkspace from "./pages/AccountWorkspace";
import LaunchSplash from "./components/LaunchSplash";
import RequestLoader from "./components/RequestLoader";
import LandingPage from "./pages/LandingPage";
import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import ApiCheckingPage from "./pages/ApiCheckingPage";
import AuthPage from "./pages/AuthPage";

function StudioShell() {
  const { isAuthenticated, auth } = useAuth();
  const reduced = useReducedMotion();
  const [launching, setLaunching] = useState(true);
  const [showSignIn, setShowSignIn] = useState(false);
  const [initialRegister,setInitialRegister]=useState(false);
  useEffect(() => {
    // The startup reveal is independent of API availability.
    const timer = window.setTimeout(() => setLaunching(false), 1400);
    return () => window.clearTimeout(timer);
  }, [reduced]);
  const [activeView, setActiveView] = useState(auth?.role === "super_admin" ? "users" : "projects");
  const [sectionSearch, setSectionSearch] = useState("");
  const [hasDatabaseProjects, setHasDatabaseProjects] = useState(false);
  const [checkerProjectId, setCheckerProjectId] = useState(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    setActiveView(auth?.role === "super_admin" ? "users" : "projects");
  }, [isAuthenticated, auth?.role]);

  useEffect(() => {
    setHasDatabaseProjects(false);
    if (!isAuthenticated || auth?.role === "super_admin") return;
    let active = true;
    listProjects().then(({ data }) => {
      if (active) setHasDatabaseProjects(data.some(project => project.db_access_enabled));
    }).catch(() => {});
    return () => { active = false; };
  }, [isAuthenticated, auth?.role, auth?.username]);

  function navigate(view) {
    setActiveView(view);
    setSectionSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  const isLanding = !isAuthenticated && !showSignIn;

  useEffect(() => {
    if (!launching) window.scrollTo({ top: 0, behavior: "instant" });
  }, [isLanding, launching]);

  return (
    <div className={`relative isolate min-h-screen ${isAuthenticated ? "premium-workspace" : ""}`}>
      {!launching && <RequestLoader />}
      <AnimatePresence mode="wait">
        {launching ? <LaunchSplash key="launch" /> : null}
      </AnimatePresence>
      {launching ? null : !isAuthenticated ? (
        showSignIn ? (
          <AuthPage initialRegister={initialRegister} onBack={() => setShowSignIn(false)} />
        ) :
          <LandingPage onSignIn={() => {setInitialRegister(false);setShowSignIn(true);}} />
      ) : (
        <WorkspaceShell activeView={activeView} onChangeView={navigate} onSectionSearch={setSectionSearch} hasDatabaseProjects={hasDatabaseProjects}>
          <div key={activeView} className={auth?.role === "super_admin" && activeView === "users" ? "control-view control-view-dashboard" : "control-view"}>
              {auth?.role === "super_admin" ? (
                activeView === "intelligence"
                  ? <Conversations query={sectionSearch} />
                  : activeView === "models" ? <SystemIntelligence query={sectionSearch} />
                  : <AccountWorkspace view={activeView} onNavigate={navigate} />
              ) : activeView === "projects" ? (
                <AdminDashboardPage onDatabaseAvailabilityChange={setHasDatabaseProjects} onOpenChecker={projectId => {
                  setCheckerProjectId(projectId);
                  navigate("checker");
                }} />
              ) : activeView === "intelligence" ? (
                <Conversations query={sectionSearch} personal />
              ) : activeView === "database" ? (
                <DatabaseDetails onOpenApplications={()=>navigate("projects")} />
              ) : activeView === "profile" ? (
                <AccountWorkspace view="profile" />
              ) : <ApiCheckingPage initialProjectId={checkerProjectId} onOpenHistory={()=>navigate("intelligence")} />}
          </div>
        </WorkspaceShell>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user"><StudioShell /></MotionConfig>
    </AuthProvider>
  );
}


