import { motion, useReducedMotion } from 'framer-motion';
import { PieChart } from 'lucide-react';
import CountUp from './reactbits/CountUp';
const colors=['#527FBC','#F5B69E','#9B94D1'];
export default function DistributionChart({title,subtitle,items}){
 const reduced=useReducedMotion();
 const entries=items.map((item,i)=>({...item,value:Math.max(0,Number(item.value)||0),color:item.color || colors[i%colors.length]}));
 const total=entries.reduce((sum,item)=>sum+item.value,0); let offset=0;
 return <section className="control-panel dashboard-distribution"><div className="flex items-center gap-3"><span className="control-metric-icon"><PieChart size={19}/></span><div><h2 className="control-section-title">{title}</h2><p className="text-xs text-steel-400">{subtitle}</p></div></div><div className="distribution-body"><div className="distribution-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="47" fill="none" stroke="rgb(var(--studio-charcoal-750))" strokeWidth="13"/>{entries.map(item=>{const portion=total?item.value/total*100:0;const start=offset;offset+=portion;return portion>0&&<motion.circle key={item.label} cx="60" cy="60" r="47" pathLength="100" fill="none" stroke={item.color} strokeWidth="13" transform="rotate(-90 60 60)" strokeDashoffset={-start} initial={reduced?false:{strokeDasharray:'0 100'}} animate={{strokeDasharray:`${portion} ${100-portion}`}} transition={{duration:.7,ease:'easeOut'}}/>})}</svg><div className="distribution-total"><small>Total</small><strong><CountUp to={total}/></strong></div></div><div className="distribution-legend">{entries.map(item=><div key={item.label} className="distribution-item"><span style={{background:item.color}}/><span>{item.label}</span><strong>{item.value}</strong><small>{total?Math.round(item.value/total*100):0}%</small></div>)}</div></div></section>
}
