import { motion } from "framer-motion";
import body from "../assets/launch-robot/body.png";
import head from "../assets/launch-robot/head.png";
import leftArm from "../assets/launch-robot/left-arm.png";
import rightArm from "../assets/launch-robot/right-arm.png";
import marker from "../assets/launch-robot/marker.png";
import "./LaunchSplash.css";

export const LAUNCH_DURATION_MS = 4600;

export default function LaunchSplash({ reducedMotion }) {
  return (
    <motion.div
      className="launch-splash fixed inset-0 z-[110] grid place-items-center overflow-hidden"
      exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.22 }}>
      <div className="flex flex-col items-center gap-1.5">
        <div className="contents" aria-hidden="true">
        <div className="launch-stage relative aspect-square select-none">
          <div className="launch-entry absolute inset-0">
            <div className="launch-shadow absolute rounded-full" />
            <div className="launch-shadow launch-shadow-core absolute rounded-full" />
            <div className="launch-float absolute inset-0">
              <img className="launch-body absolute" src={body} alt="" draggable={false} />
              <img className="launch-arm-left absolute" src={leftArm} alt="" draggable={false} />
              <img className="launch-arm-right absolute" src={rightArm} alt="" draggable={false} />
              <div className="launch-head absolute">
                <img className="size-full" src={head} alt="" draggable={false} />
                <span className="launch-lid absolute left-[25.7%]" />
                <span className="launch-lid absolute left-[58.6%]" />
                <span className="launch-pulse absolute left-[.8%] top-[11.7%]" />
                <span className="launch-pulse absolute left-[45.9%] top-[2%] [animation-delay:300ms]" />
                <span className="launch-pulse absolute left-[91.2%] top-[11.4%] [animation-delay:600ms]" />
              </div>
            </div>
          </div>
        </div>
        <div className="launch-progress relative mt-6 flex w-[min(62vw,270px)] gap-1.5">
          <div className="launch-marker absolute bottom-full mb-[5px] w-9">
            <img src={marker} className="launch-hop w-full" alt="" draggable={false} />
          </div>
          {[0, 1, 2, 3, 4].map(step => (
            <span key={step} className="h-2 flex-1 overflow-hidden rounded-full bg-[#182645]/30">
              <span className="launch-segment block h-full rounded-full"
                style={{ "--step-delay": `${2850 + step * 240}ms` }} />
            </span>
          ))}
        </div>
        <p className="mt-2 text-[1.05rem] font-bold tracking-[.02em]">
          Loading<span className="launch-dot">.</span><span className="launch-dot [animation-delay:200ms]">.</span><span className="launch-dot [animation-delay:400ms]">.</span>
        </p>
        </div>
        <span className="sr-only" role="status">Loading Universal Chatbot</span>
      </div>
    </motion.div>
  );
}
