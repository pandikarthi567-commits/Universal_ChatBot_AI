import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ShieldCheck } from "lucide-react";

const ConfirmationContext = createContext(null);

export function ConfirmationProvider({ children }) {
  const [request, setRequest] = useState(null);
  const pending = useRef(null);

  function confirm(options) {
    if (pending.current) return Promise.resolve(false);
    return new Promise(resolve => {
      pending.current = resolve;
      setRequest(options);
    });
  }

  function finish(accepted) {
    const resolve = pending.current;
    pending.current = null;
    setRequest(null);
    resolve?.(accepted);
  }

  return <ConfirmationContext.Provider value={confirm}>
    {children}
    {request && <ConfirmationCard request={request} onFinish={finish} />}
  </ConfirmationContext.Provider>;
}

export function useConfirmation() {
  return useContext(ConfirmationContext);
}

function ConfirmationCard({ request, onFinish }) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  const reducedMotion = useReducedMotion();
  const { title, message, action, destructive = false } = request;
  const Icon = destructive ? AlertTriangle : ShieldCheck;

  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    cancel.current.focus();
    return () => {
      if (element.open) element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  function finish(accepted) {
    dialog.current.close();
    onFinish(accepted);
  }

  return <dialog ref={dialog} aria-labelledby="confirmation-title" aria-describedby="confirmation-message"
    onCancel={event => { event.preventDefault(); finish(false); }}
    className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm">
    <motion.div initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: reducedMotion ? 0 : 0.2 }}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-indigo-300/40 bg-charcoal-900 p-6 shadow-2xl">
      <span className={`mb-4 grid size-11 place-items-center rounded-2xl ${destructive ? "bg-rose-100 text-rose-800" : "bg-indigo-100 text-indigo-800"}`}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <h2 id="confirmation-title" className="text-lg font-extrabold">{title}</h2>
      <p id="confirmation-message" className="mt-2 break-words text-sm leading-relaxed text-steel-400">{message}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button ref={cancel} className="studio-secondary" type="button" onClick={() => finish(false)}>Cancel</button>
        <button type="button" onClick={() => finish(true)}
          className={destructive ? "rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700" : "studio-primary"}>
          {action}
        </button>
      </div>
    </motion.div>
  </dialog>;
}
