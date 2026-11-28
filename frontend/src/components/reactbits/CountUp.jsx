import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

export default function CountUp({
  to = 0,
  duration = 0.8,
  decimals = 0,
  suffix = "",
  className = "",
}) {
  const reduced = useReducedMotion();
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (reduced) { setVal(Number(to) || 0); return; }
    const controls = animate(0, Number(to) || 0, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setVal(latest),
    });
    return () => controls.stop();
  }, [to, duration, reduced]);

  return (
    <span className={className}>
      {decimals > 0 ? val.toFixed(decimals) : Math.round(val)}
      {suffix}
    </span>
  );
}

