import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { apiRequest } from "../api/httpClient";

export default function ApprovalNotification({ onOpen }) {
  const [count, setCount] = useState(null);

  useEffect(() => {
    let request;
    function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      apiRequest("/api/auth/pending-project-approvals", { silent: true, signal: controller.signal })
        .then(({data}) => { if (!controller.signal.aborted) setCount(data.count); })
        .catch(() => {});
    }
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("approvals:changed", refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("approvals:changed", refresh);
    };
  }, []);

  const label = count === null ? "Open approval queue" :
    `${count} pending application approval${count === 1 ? "" : "s"}`;
  return <div className="shrink-0">
    <span className="sr-only" role="status">{count !== null ? label : ""}</span>
    <button type="button" onClick={onOpen} aria-label={label} title={label}
      className="relative grid size-10 place-items-center rounded-xl border border-indigo-300/55 bg-charcoal-900 text-ink hover:bg-indigo-400/10">
      <Bell size={18} aria-hidden="true"/>
      {count > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-700 px-1 text-center text-[10px] font-bold leading-4 text-white">{count > 99 ? "99+" : count}</span>}
    </button>
  </div>;
}
