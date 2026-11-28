const axios = require('axios');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const {getNextSequence} = require('../models/Counter');
const {limit} = require('./emailOtp');
let keys = [], expires = 0;
async function verify(credential, clientId) {
 const header = jwt.decode(credential,{complete:true})?.header;
 if (!header || header.alg !== 'RS256' || !header.kid) throw Error('Invalid token');
 if (Date.now() >= expires || !keys.some(k=>k.kid===header.kid)) {
  const r=await axios.get('https://www.googleapis.com/oauth2/v3/certs',{timeout:5000});
  keys=r.data.keys; expires=Date.now()+300000;
 }
 const key=keys.find(k=>k.kid===header.kid && k.kty==='RSA');
 if(!key)throw Error('Unknown key');
 const p=jwt.verify(credential,crypto.createPublicKey({key,format:'jwk'}),{algorithms:['RS256'],audience:clientId,issuer:['accounts.google.com','https://accounts.google.com']});
 if(p.email_verified!==true || !p.sub || !p.email || !p.exp || (p.azp && p.azp!==clientId))throw Error('Invalid identity');
 return p;
}
function install(router,generateTokens){
 router.get('/google/config',(req,res)=>res.json({client_id:process.env.GOOGLE_CLIENT_ID||null}));
 router.post('/google',limit('google',20),async(req,res)=>{
  const clientId=process.env.GOOGLE_CLIENT_ID, credential=req.body?.credential;
  if(!clientId)return res.status(503).json({detail:'Google sign-in is not configured.'});
  if(typeof credential!=='string'||credential.length>12000)return res.status(400).json({detail:'Google credential required.'});
  try{
   const p=await verify(credential,clientId),email=p.email.toLowerCase();
   if(email===(process.env.DEFAULT_ADMIN_EMAIL||'').toLowerCase())return res.status(403).json({detail:'Privileged accounts must use password login.'});
   let user=await User.findOne({email});
   if(user){
    if(!user.is_active||!['client','user'].includes(user.role))return res.status(403).json({detail:'Google sign-in is for client accounts only.'});
    if(user.google_sub!==p.sub)return res.status(403).json({detail:'Existing account is not linked to Google. Use password or email OTP.'});
   }else{
    // Google is authoritative for Gmail and Workspace email identities.
    if(!email.endsWith('@gmail.com')&&!p.hd)return res.status(403).json({detail:'Use a Gmail or Google Workspace account.'});
    user=await User.create({id:await getNextSequence('user'),username:'google_'+crypto.randomBytes(12).toString('hex'),email,google_sub:p.sub,password_hash:await bcrypt.hash(crypto.randomBytes(32).toString('hex'),12),role:'client',project_id:null});
   }
   return res.json(generateTokens(user,user.project_id));
  }catch(e){return res.status(401).json({detail:'Google sign-in could not be verified.'});}
 });
}
module.exports={install};
