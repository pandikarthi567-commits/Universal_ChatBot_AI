import { motion, useReducedMotion } from "framer-motion";

export default function SignalTrack() {
  const reduced = useReducedMotion();
  return (
    <span aria-hidden="true" className="signal-track block h-1 overflow-hidden rounded-full">
      <motion.span className="signal-beam block h-full w-[38%] rounded-full"
        initial={reduced ? false : { x: "-105%" }} animate={reduced ? undefined : { x: ["-105%", "270%"] }}
        transition={{ repeat: Infinity, duration: 1.35, ease: "easeInOut" }} />
    </span>
  );
}
