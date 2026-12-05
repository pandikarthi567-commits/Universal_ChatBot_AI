import WorkspaceShell from "./components/SuperAdminShell";
import Conversations from "./pages/Conversations";
import SystemIntelligence from "./pages/SystemIntelligence";
import AccountWorkspace from "./pages/AccountWorkspace";
import LaunchSplash, { LAUNCH_DURATION_MS } from "./components/LaunchSplash";
import RequestLoader from "./components/RequestLoader";
import LandingPage from "./pages/LandingPage";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getActiveRequests, subscribeRequests } from "./api/requestActivity";
import { WorkspaceRefreshContext } from "./context/WorkspaceRefresh";
import { apiRequest, getStoredToken, refreshSession } from "./api/httpClient";
import { AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import ApiCheckingPage from "./pages/ApiCheckingPage";
import AuthPage from "./pages/AuthPage";
import { ApplicationApprovals, ApplicationStatusPage } from "./pages/ApplicationAccess";
import ApplicationManagement from "./pages/ApplicationManagement";
import { ConfirmationProvider } from "./components/ConfirmationDialog";

const WORKSPACE_IDLE_MS = 30 * 60 * 1000;

function StudioShell() {
  const { isAuthenticated, auth, logout } = useAuth();
  const reduced = useReducedMotion();
  const [launching, setLaunching] = useState(true);
  const [showSignIn, setShowSignIn] = useState(false);
  const [initialRegister, setInitialRegister] = useState(false);
  const [workspaceRequested, setWorkspaceRequested] = useState(false);
  const [entryStatus, setEntryStatus] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const entryRequest = useRef(null);
  const showWorkspace = isAuthenticated && workspaceRequested;
  useEffect(() => {
    // The startup reveal is independent of API availability.
    const timer = window.setTimeout(() => setLaunching(false), reduced ? 200 : LAUNCH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [reduced]);
  const [activeView, setActiveView] = useState(auth?.role === "super_admin" ? "users" : "projects");
  const [sectionSearch, setSectionSearch] = useState("");
  const [checkerProjectId, setCheckerProjectId] = useState(null);
  const [pageRevision, setPageRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const activeRequests = useSyncExternalStore(subscribeRequests, getActiveRequests, () => 0);

  useEffect(() => {
    if (!refreshing || activeRequests) return;
    const timer = window.setTimeout(() => {
      if (getActiveRequests() === 0) setRefreshing(false);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeRequests, refreshing, pageRevision]);

  function refreshPage() {
    setRefreshing(true);
    setPageRevision(value => value + 1);
  }

  function navigate(view) {
    setActiveView(view);
    setSectionSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openProjectChat(projectId) {
    setCheckerProjectId(projectId);
    navigate("checker");
  }

  useEffect(() => {
    if (!showWorkspace) return;
    let lastActive = Date.now();
    let timer;
    function checkIdle() {
      window.clearTimeout(timer);
      const remaining = WORKSPACE_IDLE_MS - (Date.now() - lastActive);
      if (remaining <= 0) {
        setWorkspaceRequested(false);
        setShowSignIn(false);
        setCheckerProjectId(null);
      } else {
        timer = window.setTimeout(checkIdle, remaining);
      }
    }
    function recordActivity() {
      if (Date.now() - lastActive < WORKSPACE_IDLE_MS) lastActive = Date.now();
      checkIdle();
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach(event => window.addEventListener(event, recordActivity, { passive: true }));
    document.addEventListener("visibilitychange", checkIdle);
    window.addEventListener("pageshow", checkIdle);
    checkIdle();
    return () => {
      window.clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, recordActivity));
      document.removeEventListener("visibilitychange", checkIdle);
      window.removeEventListener("pageshow", checkIdle);
    };
  }, [showWorkspace]);

  useEffect(() => {
    if (!isAuthenticated) {
      setWorkspaceRequested(false);
      setCheckerProjectId(null);
    }
  }, [isAuthenticated]);

  function openAuth(register) {
    setInitialRegister(register);
    setShowSignIn(true);
    setEntryStatus("");
    setAuthNotice("");
  }

  function openWorkspace(view) {
    navigate(view);
    setWorkspaceRequested(true);
  }

  function enterDashboard(session) {
    setShowSignIn(false);
    openWorkspace(session.role === "super_admin" ? "users" : "projects");
  }

  function goHome() {
    entryRequest.current?.abort();
    entryRequest.current = null;
    setWorkspaceRequested(false);
    setShowSignIn(false);
    setCheckerProjectId(null);
    setEntryStatus("");
    setAuthNotice("");
  }

  function signOut() {
    goHome();
    logout();
  }

  async function resumeWorkspace(view) {
    if (entryRequest.current) return;
    const request = new AbortController();
    entryRequest.current = request;
    setEntryStatus("Checking your session…");
    try {
      const { data } = await apiRequest("/api/auth/me", { signal: request.signal, silent: true });
      if (request.signal.aborted || !getStoredToken()) return;
      if (data.role !== auth.role && !await refreshSession()) return;
      if (request.signal.aborted || !getStoredToken()) return;
      setEntryStatus("");
      openWorkspace(view === "profile" ? view : data.role === "super_admin" ? "users" : "projects");
    } catch (error) {
      if (request.signal.aborted) return;
      if ([401, 403, 404].includes(error.status)) {
        logout();
        openAuth(false);
        setAuthNotice("Your session ended. Please sign in again.");
      } else {
        setEntryStatus("Could not check your session. Try again.");
      }
    } finally {
      if (entryRequest.current === request) entryRequest.current = null;
    }
  }

  const isLanding = !showWorkspace && !showSignIn;

  useEffect(() => {
    if (!launching) window.scrollTo({ top: 0, behavior: "instant" });
  }, [isLanding, launching]);

  return (
    <div className={`relative isolate min-h-screen ${showWorkspace ? "premium-workspace" : ""}`}>
      {!launching && !refreshing && <RequestLoader />}
      <AnimatePresence mode="wait">
        {launching ? <LaunchSplash key="launch" reducedMotion={reduced} /> : null}
      </AnimatePresence>
      {launching ? null : !showWorkspace ? (
        showSignIn && !isAuthenticated ? (
          <AuthPage initialRegister={initialRegister} sessionNotice={authNotice} onAuthenticated={enterDashboard} onBack={() => {
            setShowSignIn(false);
            setWorkspaceRequested(false);
          }} />
        ) :
          <LandingPage
            onSignIn={() => openAuth(false)}
            onDashboard={isAuthenticated ? () => resumeWorkspace("dashboard") : undefined}
            onProfile={isAuthenticated ? () => resumeWorkspace("profile") : undefined}
            onLogout={isAuthenticated ? signOut : undefined}
            entryStatus={entryStatus}
          />
      ) : (
        <WorkspaceShell activeView={activeView} onChangeView={navigate} onSectionSearch={setSectionSearch} onHome={goHome} onLogout={signOut}
          onRefresh={refreshPage} refreshing={refreshing}>
          <WorkspaceRefreshContext.Provider value={{ revision: pageRevision, refreshing }}>
          <div key={activeView} className={auth?.role === "super_admin" && activeView === "users" ? "control-view control-view-dashboard" : "control-view"}>
              {auth?.role === "super_admin" ? (
                activeView === "intelligence"
                  ? <Conversations query={sectionSearch} />
                  : activeView === "models" ? <SystemIntelligence query={sectionSearch} />
                  : activeView === "approvals" ? <ApplicationApprovals />
                  : activeView === "application-details" ? <ApplicationManagement admin />
                  : <AccountWorkspace view={activeView} onNavigate={navigate} />
              ) : activeView === "projects" ? (
                <AdminDashboardPage onOpenChecker={openProjectChat} />
              ) : activeView === "application-status" ? (
                <ApplicationStatusPage onOpenChat={openProjectChat} />
              ) : activeView === "application-details" ? (
                <ApplicationManagement />
              ) : activeView === "profile" ? (
                <AccountWorkspace view="profile" />
              ) : <ApiCheckingPage initialProjectId={checkerProjectId} />}
          </div>
          </WorkspaceRefreshContext.Provider>
        </WorkspaceShell>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user"><ConfirmationProvider><StudioShell /></ConfirmationProvider></MotionConfig>
    </AuthProvider>
  );
}


