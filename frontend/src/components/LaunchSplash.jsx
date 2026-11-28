import { motion } from 'framer-motion';
import ChatbotSpinner from './ChatbotSpinner';
export default function LaunchSplash({label='Opening workspace…'}) {return <motion.div role="status" aria-label={label} className="chatbot-launch fixed inset-0 z-[110] grid place-items-center" exit={{opacity:0}} transition={{duration:.18}}><ChatbotSpinner/><span className="sr-only">{label}</span></motion.div>}
