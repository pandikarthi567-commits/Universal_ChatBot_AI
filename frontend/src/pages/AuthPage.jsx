import { useState, useCallback, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Mail, LockKeyhole, Eye, EyeOff, MessageCircle, User } from 'lucide-react';
import GoogleSignIn from "./GoogleSignIn";
import AuthStage from './AuthStage';
import { requestLoginOtp } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({onBack, onAuthenticated, sessionNotice, initialRegister=false}) {
  const {login,signup,loginOtp,loginGoogle}=useAuth();
  const [otpMode,setOtpMode]=useState(false),[sent,setSent]=useState(false),[code,setCode]=useState(''),[notice,setNotice]=useState('');
  function switchOtp(){setOtpMode(v=>!v);setSent(false);setCode('');setError('');setNotice('');setPassword('');}
  async function sendCode(){if(busy)return;setBusy(true);setError('');setNotice('');try{const result=await requestLoginOtp(email.trim());setSent(true);setNotice(result?.data?.message || 'Check your email for a verification code.');}catch(e){setError(e.message);}finally{setBusy(false);}}
  const reduced=useReducedMotion();
  const [mode,setMode]=useState(initialRegister), [email,setEmail]=useState(''), [password,setPassword]=useState(''), [confirm,setConfirm]=useState(''), [visible,setVisible]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [manualFields,setManualFields]=useState({});
  const manualEntry=key=>({readOnly:!manualFields[key],onFocus:()=>setManualFields(v=>({...v,[key]:true})),onClick:()=>setManualFields(v=>({...v,[key]:true}))});
  const [profile,setProfile]=useState({username:''});
  const updateProfile=key=>value=>setProfile(p=>({...p,[key]:value}));
  const [revealed,setRevealed]=useState(false);
  const reveal=useCallback(()=>setRevealed(true),[]);
  useEffect(()=>{if(reduced)return; const t=setTimeout(reveal,5000);return ()=>clearTimeout(t);},[reduced,reveal,mode]);
  const showForm=Boolean(reduced)||revealed;
  const input='w-full rounded-[13px] border border-[#c8d0e4] bg-[#f8f6ff] py-3 pl-11 pr-12 text-[15px] text-[#182645] outline-none focus:border-[#607ca8] focus:ring-4 focus:ring-[#8DB9F0]/40';
  function toggle(){setManualFields({});setOtpMode(false);setSent(false);setCode('');setNotice('');setEmail('');setRevealed(false);setMode(v=>!v);setPassword('');setConfirm('');setError('');setVisible(false);}
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (otpMode && !sent) { await sendCode(); return; }
    setError('');
    if (mode && password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      let session;
      if (mode) session = await signup({...profile, email: email.trim(), password});
      else if (otpMode) session = await loginOtp(email.trim(), code);
      else session = await login(email.trim(), password);
      onAuthenticated(session);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }
  const field=(label,value,setter,Icon,type='text',placeholder='',extra={})=><label className="block text-sm font-semibold">{label}<span className="relative mt-2 block"><Icon className="absolute left-3.5 top-3.5 text-[#374764]" size={19}/><input className={input} value={value} onChange={e=>setter(e.target.value)} type={type} placeholder={placeholder} required disabled={busy} {...extra}/></span></label>;
  return <main className="auth-reference-page fixed inset-0 z-40 isolate overflow-y-auto bg-[#E9E8F8] text-[#182645]">
    {!reduced&&<AuthStage key={mode?"register":"login"} onReveal={reveal}/>}
    <button onClick={onBack} className="fixed right-4 top-4 z-20 flex items-center gap-2 rounded-full border border-[#c8d0e4] bg-white/70 px-4 py-2 text-sm text-[#182645]"><ArrowLeft size={16}/> Home</button>
    {showForm&&<motion.div initial={reduced?false:{opacity:0,x:46}} animate={{opacity:1,x:0}} transition={{duration:reduced?0:1,ease:[.65,0,.2,1]}} className="relative z-10 flex min-h-full items-center justify-center px-4 pb-6 pt-[min(48vh,330px)] min-[821px]:justify-end min-[821px]:px-[5vw] min-[821px]:py-7 pointer-events-none">
    <div className="pointer-events-auto w-full max-w-[440px] min-[821px]:w-[min(440px,44vw)] [perspective:1600px]">
      <motion.section key={String(mode)} initial={reduced?false:{rotateY:0,opacity:1}} animate={{rotateY:0,opacity:1}} transition={{duration:reduced?0:.4}} className={`rounded-[24px] border border-white/90 bg-white/85 p-6 text-[#182645] shadow-[0_28px_68px_-24px_rgba(38,61,116,.42)] backdrop-blur-xl ${mode?"sm:p-7":"sm:p-9"}`}>
        <div className="mb-7 flex items-center gap-3 text-xl font-extrabold tracking-tight"><span className="rounded-xl bg-gradient-to-br from-[#8DB9F0] to-[#F5B69E] p-2.5 text-[#182645]"><MessageCircle size={24}/></span>Universal AI Chatbot</div>
        <h1 className="text-3xl font-extrabold tracking-tight">{mode?'Create your account':'Welcome Back!'}</h1>
        {sessionNotice && !mode && <p role="status" className="mt-2 text-sm text-[#374764]">{sessionNotice}</p>}
        <p className="mb-6 mt-2 text-sm leading-6 text-[#374764]">{mode?'Create your account. An administrator can assign an application after registration.':'Sign in to continue to your AI assistant.'}</p>
        <form autoComplete="off" onSubmit={submit} className="space-y-4" aria-busy={busy}>
          {mode&&field('Username',profile.username,updateProfile('username'),User,'text','your.username',{minLength:3,maxLength:40,pattern:'[a-zA-Z0-9_.-]{3,40}',autoComplete:'username'})}
          {field('Email address',email,v=>{setEmail(v);setSent(false);setCode('');setNotice('');},Mail,'email','you@company.com',{autoComplete:'off',...manualEntry('email'),disabled:busy})}
          {!otpMode&&<div className="relative">{field('Password',password,setPassword,LockKeyhole,visible?'text':'password','Enter your password',{autoComplete:'new-password',minLength:mode?12:undefined,...manualEntry('password')})}<button type="button" aria-label={visible?'Hide password':'Show password'} className="absolute bottom-1 right-1 grid h-10 w-10 place-items-center text-[#374764]" onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>}
          {otpMode&&sent&&field('Verification code',code,setCode,LockKeyhole,'text','000000',{inputMode:'numeric',pattern:'[0-9]{6}',maxLength:6,autoComplete:'one-time-code'})}
          {notice&&<p role="status" className="text-sm text-[#374764]">{notice}</p>}
          {mode&&<>{field('Confirm password',confirm,setConfirm,LockKeyhole,'password','Repeat password',{autoComplete:'new-password'})}</>}
          {!mode&&<p className="text-xs text-[#374764]">Forgot password? Contact your workspace administrator.</p>}
          {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button disabled={busy} className="h-[52px] w-full rounded-[13px] bg-[#F5B69E] font-bold text-[#182645] shadow-lg transition hover:brightness-110 disabled:opacity-60">{busy?'Please wait…':mode?'Sign Up':otpMode?(sent?'Verify & Sign In':'Send OTP'):'Sign In'}</button>
          {otpMode&&sent&&<button type="button" disabled={busy} onClick={sendCode} className="text-sm text-[#315b91]">Resend code</button>}
        </form>
        {!mode&&<><div className="my-4 flex items-center gap-3 text-xs text-[#374764]"><span className="h-px flex-1 bg-[#c8d0e4]"/>or<span className="h-px flex-1 bg-[#c8d0e4]"/></div><button type="button" disabled={busy} onClick={switchOtp} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#c8d0e4] bg-[#f8f6ff] py-3 font-semibold text-[#182645] hover:bg-[#E9E8F8]"><Mail size={18}/>{otpMode?'Continue with password':'Continue with email OTP'}</button></>}
        {!otpMode&&<GoogleSignIn onCredential={async credential=>{setBusy(true);setError('');try{onAuthenticated(await loginGoogle(credential));}catch(e){setError(e.message);}finally{setBusy(false);}}} onError={setError}/>}
        <p className="mt-6 text-center text-sm text-[#374764]">{mode?'Already have an account?':"Don't have an account?"} <button disabled={busy} onClick={toggle} className="font-bold text-[#315b91] hover:underline">{mode?'Sign In':'Sign Up'}</button></p>
      </motion.section>
    </div>
    </motion.div>}
  </main>;
}
