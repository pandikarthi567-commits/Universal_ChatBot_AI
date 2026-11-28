import { motion, useReducedMotion } from "framer-motion";

const variants = {
  hidden: { opacity: 0, y: 12, scale: 0.993 },
  ready: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -8, scale: 0.993 },
};

export default function AnimatedContent({ children, className }) {
  const reduced = useReducedMotion();
  return (
    <motion.main className={className} variants={variants} initial={reduced ? false : "hidden"} animate="ready"
      exit={reduced ? undefined : "exit"} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.main>
  );
}
