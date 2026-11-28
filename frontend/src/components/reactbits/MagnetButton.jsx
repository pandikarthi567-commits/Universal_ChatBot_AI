import { motion, useReducedMotion } from "framer-motion";

export default function MagnetButton({ children, disabled = false, ...props }) {
  const reduced = useReducedMotion();
  return (
    <motion.button disabled={disabled} whileTap={disabled || reduced ? undefined : { scale: .97 }} {...props}>
      {children}
    </motion.button>
  );
}
