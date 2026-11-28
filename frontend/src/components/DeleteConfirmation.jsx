import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2, Trash2 } from "lucide-react";

export default function DeleteConfirmation({ title, name, description, onClose, onConfirm }) {
  const dialog = useRef(null);
  const inFlight = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const reduced = useReducedMotion();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(failure.message || "Deletion failed. Try again.");
      inFlight.current = false;
      setPending(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event=>{event.preventDefault();if(!pending) onClose();}}
    className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-auto rounded-[1.4rem] bg-transparent p-0 text-ink backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm">
    <motion.div initial={reduced?false:{opacity:0,y:18,scale:.94}} animate={{opacity:1,y:0,scale:1}}
      transition={reduced?{duration:0}:{type:"spring",stiffness:320,damping:24}}
      className="rounded-[1.4rem] border border-rose-300/45 bg-charcoal-900 p-5 shadow-2xl sm:p-6">
      <motion.div initial={reduced?false:{rotate:-14,scale:.8}} animate={{rotate:0,scale:1}}
        transition={reduced?{duration:0}:{type:"spring",stiffness:280,damping:14}}
        className="mb-4 grid size-12 place-items-center rounded-2xl bg-rose-100 text-rose-700"><Trash2 size={24} aria-hidden="true"/></motion.div>
      <h2 id={titleId} className="text-xl font-extrabold">{title}</h2>
      <p className="mt-2 break-all font-bold">{name}</p>
      <p id={descriptionId} className="mt-1 text-sm text-steel-400">{description}</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-100 p-3 text-sm text-rose-900">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" autoFocus disabled={pending} onClick={onClose} className="studio-secondary">Cancel</button>
        <button type="button" disabled={pending} onClick={confirm} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-65">
          {pending && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true"/>}{pending?"Deleting…":title}
        </button>
      </div>
    </motion.div>
  </dialog>;
}
