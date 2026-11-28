import SignalTrack from "./SignalTrack";
import { motion, useReducedMotion } from "framer-motion";
import { Bot } from "lucide-react";

export default function StudioLoader({ label, compact = false }) {
  const reduced = useReducedMotion();
  if (compact) {
    return (
      <span role="status" className="inline-flex items-center gap-2">
        <motion.span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-current border-r-transparent"
          animate={reduced ? undefined : { rotate: 360 }} transition={{ repeat: Infinity, duration: 0.85, ease: "linear" }} />
        {label}
      </span>
    );
  }

  return (
    <div role="status" className="flex items-center gap-3 text-sm font-semibold text-steel-300">
      <span aria-hidden="true" className="relative grid h-10 w-10 shrink-0 place-items-center text-coral-300">
        <motion.span className="absolute inset-0 rounded-full border border-current border-r-transparent"
          animate={reduced ? undefined : { rotate: 360 }} transition={{ repeat: Infinity, duration: 1.7, ease: "linear" }} />
        <Bot size={19} />
      </span>
      <span className="min-w-32 space-y-2"><span className="block">{label}</span><SignalTrack /></span>
    </div>
  );
}
