import { motion, useReducedMotion } from "framer-motion";

const ribbons = [
  { name: "violet", x: [0, 95, 0], y: [0, 50, 0], angle: [-16, -5, -16], duration: 24 },
  { name: "teal", x: [0, -85, 0], y: [0, 68, 0], angle: [17, 3, 17], duration: 30 },
  { name: "blue", x: [0, 64, 0], y: [0, -42, 0], angle: [-11, -21, -11], duration: 27 },
];

export default function AnimatedBackdrop() {
  const reduced = useReducedMotion();
  return (
    <div aria-hidden="true" className="studio-aurora pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {ribbons.map(({ name, x, y, angle, duration }) => (
        <motion.div key={name} className={`studio-ribbon studio-ribbon-${name}`}
          animate={reduced ? undefined : { x, y, rotate: angle }}
          transition={{ duration, repeat: Infinity, ease: "easeInOut" }} />
      ))}
      <div className="studio-mesh absolute inset-0" />
    </div>
  );
}
