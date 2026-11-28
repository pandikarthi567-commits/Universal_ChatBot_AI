import { motion, useReducedMotion } from "framer-motion";
import { Bot, Database, FileDown, Image } from "lucide-react";

const nodes = [
  { Icon: Database, position: "left-[10%] top-[26%]", delay: 0 },
  { Icon: Image, position: "right-[10%] top-[32%]", delay: 0.5 },
  { Icon: FileDown, position: "bottom-[9%] right-[27%]", delay: 1 },
];

export default function OrbitArtwork({ compact = false }) {
  const reduced = useReducedMotion();
  return (
    <div aria-hidden="true" className={`orbit-artwork relative mx-auto grid aspect-square w-full place-items-center ${compact ? "max-w-[10rem]" : "max-w-[26rem]"}`}>
      <span className="orbit-ring absolute inset-[11%] rotate-[25deg]" />
      <span className="orbit-ring absolute inset-[22%] -rotate-[32deg]" />
      <motion.div className="absolute inset-[12%]" animate={reduced ? undefined : { rotate: 360 }}
        transition={{ duration: 18, repeat: Infinity, ease: "linear" }}>
        <span className="orbit-satellite absolute left-1/2 top-0 h-2.5 w-2.5 -translate-y-1/2 rounded-full" />
      </motion.div>
      <motion.div className="orbit-core z-10 grid w-[34%] aspect-square place-items-center rounded-[28%]"
        animate={reduced ? undefined : { y: [0, -6, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
        <Bot className="h-1/2 w-1/2" strokeWidth={1.35} />
      </motion.div>
      {nodes.map(({ Icon, position, delay }, index) => (
        <motion.span key={index} className={`orbit-node absolute grid h-[13%] w-[13%] place-items-center rounded-[28%] ${position}`}
          animate={reduced ? undefined : { y: [0, 5, 0] }}
          transition={{ duration: 3.6, repeat: Infinity, delay, ease: "easeInOut" }}>
          <Icon className="h-1/2 w-1/2" strokeWidth={1.6} />
        </motion.span>
      ))}
    </div>
  );
}
