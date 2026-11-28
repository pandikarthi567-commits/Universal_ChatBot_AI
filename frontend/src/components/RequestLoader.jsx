import ChatbotSpinner from "./ChatbotSpinner";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence } from "framer-motion";
import { getPendingRequests, subscribeRequests } from "../api/requestActivity";
import { motion } from "framer-motion";

// Keep the loader visible for at least 600 ms to avoid flicker on fast responses.
// Data still loads immediately; the visual delay never delays an API result.
export default function RequestLoader() {
  const pending = useSyncExternalStore(subscribeRequests, getPendingRequests, () => 0);
  const [visible, setVisible] = useState(false);
  const [shownAt, setShownAt] = useState(0);
  useEffect(() => {
    if (pending > 0) {
      if (!visible) { setShownAt(Date.now()); setVisible(true); }
      return;
    }
    if (!visible) return;
    const timer = setTimeout(() => setVisible(false), Math.max(0, 600 - (Date.now() - shownAt)));
    return () => clearTimeout(timer);
  }, [pending, visible, shownAt]);
  return <AnimatePresence>{visible && <motion.div key="request-loader" role="status" aria-label="Loading data" className="fixed inset-0 z-[110] grid place-items-center bg-[#182645]/10 backdrop-blur-[1px]" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}><ChatbotSpinner/><span className="sr-only">Loading data…</span></motion.div>}</AnimatePresence>;
}
