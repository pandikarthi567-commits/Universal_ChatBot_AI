import { motion, useReducedMotion } from "framer-motion";

export default function SpotlightCard({ children, className = "", delay = 0, ...props }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 20, scale: .985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: reduced ? 0 : .48, delay: reduced ? 0 : delay, ease: [.22, 1, .36, 1] }}
      className={`glass-panel relative overflow-hidden rounded-2xl transition-colors duration-300 ${className}`}
      {...props}
    >
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}
