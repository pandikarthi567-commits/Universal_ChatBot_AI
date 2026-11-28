import { motion, useReducedMotion } from 'framer-motion';

// React Bits-style scroll reveal and cursor spotlight. No wrapper changes the layout.
export default function LandingCard({ as = 'div', className = '', children, delay = 0, ...props }) {
  const reduced = useReducedMotion();
  const Component = as === 'article' ? motion.article : motion.div;
  const onPointerMove = e => {
    if (reduced || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX-r.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY-r.top}px`);
  };
  return <Component initial={reduced ? false : {opacity:0,y:22}} whileInView={{opacity:1,y:0}}
    viewport={{once:true,amount:'some'}} transition={{duration:reduced?0:.5,delay:reduced?0:delay,ease:[.22,1,.36,1]}}
    whileHover={reduced?undefined:{y:-4}} {...props} {...(reduced?{initial:false,whileHover:undefined,transition:{duration:0}}:{})} onPointerMove={onPointerMove}
    className={`${className} rb-landing-card`}>{children}<span className="rb-landing-spotlight" aria-hidden="true" /></Component>;
}
