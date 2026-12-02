const crypto = require('crypto');
const mail = require('./emailService');
const {spawn} = require('child_process');
const path = require('path');
const Otp = require('../models/LoginOtp');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const {getNextSequence} = require('../models/Counter');
const reserved = email => email === (process.env.DEFAULT_ADMIN_EMAIL || '').trim().toLowerCase();
const eligible = user => user && user.is_active && ['client','user','admin'].includes(user.role);
const digest = (email,challenge,code) => crypto.createHmac('sha256',process.env.JWT_SECRET).update(JSON.stringify([email,challenge,code])).digest('hex');
const normalized = v => typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? v.trim().toLowerCase() : null;
const limits = new Map();
function limit(kind,max) {return (req,res,next)=>{
 const now=Date.now();for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
 const key=kind+':'+req.ip;let e=limits.get(key);
 if(!e){if(limits.size>=10000)return res.status(429).json({detail:'Try again later'});e={count:0,until:now+900000};limits.set(key,e);}
 if(++e.count>max)return res.status(429).json({detail:'Too many attempts. Try again later.'});next();
};}
function send(email,code,message){return new Promise((resolve,reject)=>{
 const child=spawn(process.env.SMTP_PYTHON || (process.platform==='win32'?'python':'python3'),[path.join(__dirname,'sendOtp.py')],{stdio:['pipe','ignore','pipe'],windowsHide:true});
 const timer=setTimeout(()=>{child.kill();reject(new Error('Mail timeout'));},25000);
 child.stderr.on('data',chunk=>console.warn('SMTP diagnostic:',String(chunk).trim().slice(0,100)));
 child.on('error',()=>{clearTimeout(timer);reject(new Error('Mail unavailable'));});
 child.on('close',n=>{clearTimeout(timer);n===0?resolve():reject(new Error('Mail failed'));});
 child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify({email,code,message}));
});}
function install(router,generateTokens){
 router.post('/otp/request',limit('send',8),async(req,res)=>{
  const email=normalized(req.body?.email);if(!email)return res.status(400).json({detail:'Enter a valid email address.'});
  if(!mail.configured())return res.status(503).json({detail:'Email sign-in is not configured.'});
  const generic=()=>res.json({message:'If this account is eligible, a sign-in code will be sent.'});
  try{
   const user=await User.findOne({email});
   if(reserved(email)||(user&&!eligible(user)))return generic();
   const challenge=crypto.randomBytes(16).toString('hex'),code=String(crypto.randomInt(0,1000000)).padStart(6,'0');
   const now=new Date();
   try{await Otp.findOneAndUpdate({email,$or:[{next_send:{$lte:now}},{next_send:{$exists:false}}]},{$set:{challenge,digest:digest(email,challenge,code),attempts:5,delivery_status:"pending",delivery_provider:null,user_id:user?.id ?? null,expires_at:new Date(Date.now()+300000),next_send:new Date(Date.now()+60000)}},{upsert:true,new:true});}catch(e){if(e.code===11000)return res.status(429).json({detail:"Please wait 60 seconds before requesting another code."});throw e;}
   try{const provider=await mail.send(email,code,send,{name:user?.username || "User",requestedAt:now});await Otp.updateOne({email,challenge},{$set:{delivery_status:"accepted",delivery_provider:provider}});}catch{await Otp.deleteOne({email,challenge});return res.status(503).json({detail:'Email delivery unavailable. Try again later.'});}
   return res.json({message:"Verification code accepted by email service. Check your inbox or spam folder."});
  }catch{return res.status(500).json({detail:'Could not request sign-in code.'});}
 });
 router.post('/otp/verify',limit('verify',30),async(req,res)=>{
  const email=normalized(req.body?.email),code=req.body?.code;
  const invalid=()=>res.status(401).json({detail:'Invalid or expired code.'});
  if(!email||typeof code!=='string'||!/^\d{6}$/.test(code))return invalid();
  try{
   const entry=await Otp.findOneAndUpdate({email,delivery_status:"accepted",expires_at:{$gt:new Date()},attempts:{$gt:0}},{$inc:{attempts:-1}},{new:true});if(!entry)return invalid();
   if(!crypto.timingSafeEqual(Buffer.from(entry.digest,'hex'),Buffer.from(digest(email,entry.challenge,code),'hex')))return invalid();
   const consumed=await Otp.deleteOne({_id:entry._id,challenge:entry.challenge,expires_at:{$gt:new Date()}});if(!consumed.deletedCount)return invalid();
   if(reserved(email))return invalid();
   let user=await User.findOne({email});
   if(entry.user_id!=null && (!eligible(user)||user.id!==entry.user_id))return invalid();
   if(entry.user_id==null){
    if(user)return invalid(); // account appeared after request; require a fresh challenge
    try{user=await User.create({id:await getNextSequence('user'),username:'otp_'+crypto.randomBytes(12).toString('hex'),email,password_hash:await bcrypt.hash(crypto.randomBytes(32).toString('hex'),12),role:'client',project_id:null,email_verified_at:new Date()});}catch(e){if(e.code===11000)return invalid();throw e;}
   }else{
    const verified=await User.updateOne({id:user.id,email,is_active:true,role:{$in:['client','user','admin']}},{$set:{email_verified_at:new Date()}});if(!verified.matchedCount)return invalid();
   }
   return res.json(generateTokens(user,user.project_id));
  }catch{return res.status(500).json({detail:'Could not verify sign-in code.'});}
 });
}
module.exports={install,limit};
