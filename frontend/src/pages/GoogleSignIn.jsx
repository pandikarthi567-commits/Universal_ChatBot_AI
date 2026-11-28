import {useEffect,useRef} from 'react';
import {googleConfig} from '../api/authApi';
let scriptPromise, initializedId, activeCallbacks;
function loadGoogle(){
 if(window.google?.accounts?.id)return Promise.resolve();
 if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{scriptPromise=null;s.remove();reject(new Error('Google sign-in unavailable.'));};document.head.appendChild(s);});
 return scriptPromise;
}
export default function GoogleSignIn({onCredential,onError}){
 const ref=useRef(null),callbacks=useRef({onCredential,onError});callbacks.current={onCredential,onError};
 useEffect(()=>{let active=true;(async()=>{try{const result=await googleConfig();const id=result.data?.client_id;if(!id)return;await loadGoogle();if(!active||!ref.current)return;activeCallbacks=callbacks;if(initializedId!==id){window.google.accounts.id.initialize({client_id:id,callback:r=>{if(r.credential)activeCallbacks?.current.onCredential(r.credential);},auto_select:false});initializedId=id;}ref.current.replaceChildren();window.google.accounts.id.renderButton(ref.current,{theme:'outline',size:'large',text:'continue_with',width:Math.min(320,ref.current.clientWidth||280)});}catch(e){if(active)callbacks.current.onError(e.message);}})();return()=>{active=false;if(activeCallbacks===callbacks)activeCallbacks=null;};},[]);
 return <div className="mt-3 flex justify-center" ref={ref}/>;
}
