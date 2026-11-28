import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mountAuthAnimation } from './authAnimation';
import './AuthStage.css';
const messages = ['Hello! 👋','How can I help you?','Ask me anything!',"I'm here to assist you.",'Instant AI Support'];
export default function AuthStage({onReveal}) {
  const root = useRef(null);
  useEffect(()=>{
    let dispose;
    const frame=requestAnimationFrame(()=>{ if(root.current) dispose=mountAuthAnimation(THREE,root.current,onReveal); });
    return ()=>{cancelAnimationFrame(frame);dispose?.();};
  },[onReveal]);
  return <div ref={root} className="auth-stage-root" aria-hidden="true">
    <div className="stage"><i className="orb1"/><i className="orb2"/><canvas id="webgl-canvas"/><div className="webgl-fallback" hidden>3D preview unavailable. Authentication remains available.</div></div>
    <div className="bubble-zone"><div className="scene">{messages.map((message,i)=><div key={message} className={`b b${i+1} ${i%2?'r':''}`}><div className="bi"><span className="av"/><span className="tx"><span className="gh">{message}</span><span className="ty"/><span className="dots" hidden><i/><i/><i/></span></span></div></div>)}</div></div>
  </div>;
}
