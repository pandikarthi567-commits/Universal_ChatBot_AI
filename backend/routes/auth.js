const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");
const { getNextSequence } = require("../models/Counter");
const { JWT_SECRET, JWT_REFRESH_SECRET, authenticateToken, requireAdmin } = require("../middleware/auth");

const router = express.Router();
const emailOtp = require("../services/emailOtp");
router.post("/register", (req,res)=>res.status(403).json({detail:"Public administrator registration disabled"}));

const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || "120s";
const REFRESH_EXPIRES_IN = "7d";

function generateTokens(user, projectId = null) {
  const payload = {
    user_id: user.id,
    username: user.username,
    role: user.role === "super_admin" ? "super_admin" : "user",
    project_id: projectId || null,
  };

  const access_token = jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_EXPIRES_IN });
  const refresh_token = jwt.sign({ ...payload, token_type: "refresh" }, JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_EXPIRES_IN,
  });

  return {
    access_token,
    refresh_token,
    token_type: "bearer",
    role: user.role === "super_admin" ? "super_admin" : "user",
    project_id: projectId || null,
    expires_in_seconds: 120,
    expires_in_minutes: 2,

    email: user.email,
    username: user.username,

  };
}

emailOtp.install(router, generateTokens);
require("../services/googleLogin").install(router, generateTokens);

// Seed superadmin helper
async function ensureSuperAdmin() {
  try {
    const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || "").trim().toLowerCase();
    const adminPass = process.env.DEFAULT_ADMIN_PASSWORD;

    if (!adminEmail || !adminPass || adminPass.length < 12 || adminPass === "your_secure_admin_password") return;
    const existing = await User.findOne({email: adminEmail});
    // Promote only a previously privileged account matching the explicit deployment configuration.
    if (existing && existing.role === "admin" && existing.is_active && await bcrypt.compare(adminPass, existing.password_hash)) {
      await User.updateOne({id: existing.id, role: "admin"}, {$set:{role:"super_admin"}});
      console.log("Existing configured administrator promoted to Super Admin.");
    }

    if (!existing) {
      const username = await User.exists({username:"admin"}) ? "superadmin_" + require("crypto").randomBytes(8).toString("hex") : "admin";
      const id = await getNextSequence("user");
      const hashed = await bcrypt.hash(adminPass, 10);
      const user = new User({
        id,
        username,
        email: adminEmail,
        password_hash: hashed,
        role: "super_admin",

        is_active: true,
      });
      await user.save();
      console.log(`✅ Default Superadmin seeded: ${adminEmail}`);
    }
  } catch (err) {
    console.warn("⚠️ Superadmin seeding warning:", err.message);
  }
}

// Public signup is bounded per IP to reduce automated account creation.
const signupAttempts = new Map();
function limitSignup(req,res,next) {
  const now = Date.now();
  for (const [key, entry] of signupAttempts) if (entry.until <= now) signupAttempts.delete(key);
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  let entry = signupAttempts.get(key);
  if (!entry) {
    if (signupAttempts.size >= 10000) return res.status(429).json({detail:"Registration busy. Try again later."});
    entry = {count:0,until:now+15*60*1000}; signupAttempts.set(key,entry);
  }
  if (++entry.count > 10) return res.set('Retry-After', String(Math.ceil((entry.until-now)/1000))).status(429).json({detail:"Too many registration attempts. Try again later."});
  next();
}
// Public signup: new accounts have no project access until assigned by an administrator.
router.post("/signup", limitSignup, async (req, res) => {
  try {
    const { email, password, username } = req.body;
    if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim()) || email.length > 254 || typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72) return res.status(400).json({detail:"Valid email and password of at least 12 characters (maximum 72 bytes) required."});
    if (typeof username !== "string" || !/^[a-zA-Z0-9_.-]{3,40}$/.test(username.trim())) return res.status(400).json({detail:"Username must contain 3–40 letters, numbers, dots, underscores or hyphens."});
    const clean = email.trim().toLowerCase();
    if (clean === (process.env.DEFAULT_ADMIN_EMAIL || "").trim().toLowerCase()) return res.status(409).json({detail:"Account already exists."});
    const user = await User.create({id:await getNextSequence("user"), username:username.trim().toLowerCase(), email:clean, password_hash:await bcrypt.hash(password,12), role:"user", project_id:null});
    return res.status(201).json(generateTokens(user,null));
  } catch (err) { return res.status(err.code === 11000 ? 409 : 500).json({detail:err.code === 11000 ? "Account already exists." : "Registration failed."}); }
});

// POST /api/auth/login
router.post("/login", emailOtp.limit("password", 20), async (req, res) => {
  try {
    const { username, password } = req.body;
    if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password || username.length > 254 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ detail: "Username/email and password required" });
    }

    const lookup = username.trim().toLowerCase();
    let user = await User.findOne({
      $or: [{ username: lookup }, { email: lookup }],
    });

    if (!user) {
      return res.status(401).json({ detail: "Invalid username or password" });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ detail: "Invalid username or password" });
    }

    if (!user.is_active) {
      return res.status(403).json({ detail: "Account is disabled" });
    }

    const tokenResponse = generateTokens(user, user.role === "super_admin" ? null : user.project_id);
    res.json(tokenResponse);
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/auth/refresh - Refresh Access Token (120s cycle)
router.post("/refresh", async (req, res) => {
  try {
    const refreshToken =
      req.body?.refresh_token ||
      (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]) ||
      req.headers["x-refresh-token"];

    if (!refreshToken) {
      return res.status(400).json({ detail: "refresh_token is required" });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ detail: "Invalid or expired refresh token" });
    }
    if (decoded?.token_type !== "refresh") {
      return res.status(401).json({ detail: "Invalid or expired refresh token" });
    }

    if (User.db.readyState !== 1) {
      return res.status(503).json({ detail: "Session service temporarily unavailable" });
    }
    const user = await User.findOne({ id: decoded.user_id, is_active: true });
    if (!user) {
      return res.status(401).json({ detail: "User account is no longer active" });
    }

    return res.json(generateTokens(user, user.role === "super_admin" ? null : user.project_id));
  } catch (err) {
    console.error("Token refresh error:", err);
    res.status(500).json({ detail: err.message });
  }
});

// Explicit field allowlist: no passwords, tokens, or integration credentials.
const profileFields = "id username email role project_id is_active created_at -_id";
const personalProfileFields = profileFields + " full_name profile_phone bio";
router.get("/me", authenticateToken, async (req,res) => {
  if (!(req.user.user_id > 0)) return res.status(403).json({detail:"User account required"});
  try {
    const user = await User.findOne({id:req.user.user_id,is_active:true}).select(personalProfileFields).lean();
    if (!user) return res.status(404).json({detail:"Account not found"});
    res.set("Cache-Control","no-store").json(user);
  } catch {res.status(500).json({detail:"Could not load profile"});}
});
router.patch("/me", authenticateToken, async (req,res) => {
  if (!["super_admin","admin","client","user"].includes(req.user.role) || !Number.isSafeInteger(req.user.user_id)) {
    return res.status(403).json({detail:"User account required"});
  }
  const {full_name,profile_phone,bio}=req.body || {};
  if (typeof full_name!=="string" || !full_name.trim() || full_name.trim().length>100 ||
      typeof profile_phone!=="string" || profile_phone.trim().length>32 ||
      typeof bio!=="string" || bio.trim().length>500) {
    return res.status(400).json({detail:"Enter a full name and check the profile field lengths."});
  }
  try {
    const user=await User.findOneAndUpdate(
      {id:req.user.user_id,is_active:true},
      {$set:{full_name:full_name.trim(),profile_phone:profile_phone.trim(),bio:bio.trim()}},
      {new:true,runValidators:true}
    ).select(personalProfileFields).lean();
    if (!user) return res.status(404).json({detail:"Account not found"});
    res.set("Cache-Control","no-store").json(user);
  } catch {
    res.status(500).json({detail:"Could not save your profile"});
  }
});

router.get("/system-overview", requireAdmin, async (req,res) => {
  try {
    const Project = require("../models/Project");
    const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
    const [users,projects,counts] = await Promise.all([
      User.find({}).select(profileFields).sort({id:1}).skip((page-1)*200).limit(200).lean(),
      Project.find({}).select("id name project_code description is_active approval_status owner_user_id created_by created_at -_id").sort({id:1}).lean(),
      Promise.all([User.countDocuments(),User.countDocuments({is_active:true}),Project.countDocuments(),require("../models/Endpoint").countDocuments(),require("../models/Intent").countDocuments(),require("../models/ProjectKnowledge").countDocuments(),require("../models/Conversation").countDocuments()])
    ]);
    const [admins,clients,usage]=await Promise.all([User.countDocuments({role:'admin'}),User.countDocuments({role:{$in:['client','user']}}),require('../models/ChatMessage').aggregate([{$group:{_id:'$project_id',messages:{$sum:1},questions:{$sum:{$cond:[{$eq:['$role','user']},1,0]}},last_activity:{$max:'$created_at'}}}])]);
    const since=new Date(); since.setUTCHours(0,0,0,0); since.setUTCDate(since.getUTCDate()-729);
    const dailyActivity=await require("../models/ChatMessage").aggregate([
      {$match:{created_at:{$gte:since}}},
      {$group:{
        _id:{day:{$dateToString:{format:"%Y-%m-%d",date:"$created_at",timezone:"UTC"}},session:"$session_id",project:"$project_id"},
        messages:{$sum:1},
        questions:{$sum:{$cond:[{$eq:["$role","user"]},1,0]}},
        conversations:{$max:{$cond:[{$eq:["$role","user"]},1,0]}}
      }},
      {$group:{_id:{day:"$_id.day",project:"$_id.project"},messages:{$sum:"$messages"},questions:{$sum:"$questions"},conversations:{$sum:"$conversations"}}},
      {$group:{_id:"$_id.day",messages:{$sum:"$messages"},questions:{$sum:"$questions"},conversations:{$sum:"$conversations"},projects:{$sum:1}}},
      {$sort:{_id:1}}
    ]).allowDiskUse(true);
    const dailyMessages=dailyActivity.map(({_id,messages})=>({_id,messages}));
    const dailyConversations=dailyActivity.map(({_id,conversations})=>({_id,conversations}));
    res.set("Cache-Control","no-store").json({users,projects,page,pageSize:200,usage,admins,clients,dailyMessages,dailyMessageDays:730,dailyConversations,dailyActivity,counts:Object.fromEntries(["Users","Active users","Applications","Endpoints","Intents","Knowledge items","Conversations"].map((k,i)=>[k,counts[i]]))});
  } catch {res.status(500).json({detail:"Could not load system overview"});}
});
router.patch('/projects/:id/owner',requireAdmin,async(req,res)=>{
 try {const id=Number(req.params.id),owner=Number(req.body.owner_user_id); if(!Number.isSafeInteger(id)||!Number.isSafeInteger(owner)||owner<1||!await User.exists({id:owner,is_active:true,role:{$in:['admin','client','user']}}))return res.status(400).json({detail:'Active workspace user required'}); const p=await require('../models/Project').findOneAndUpdate({id},{$set:{owner_user_id:owner}},{new:true}).select('id owner_user_id');if(!p)return res.status(404).json({detail:'Project not found'});res.json(p);}catch(e){res.status(500).json({detail:'Could not update owner'});}
});
router.get("/pending-project-approvals", requireAdmin, async (req,res)=>{
  try {
    const count=await require("../models/Project").countDocuments({approval_status:"pending"});
    res.set("Cache-Control","no-store").json({count});
  } catch {
    res.status(503).json({detail:"Approval notifications unavailable"});
  }
});
router.patch("/projects/:id/approve", requireAdmin, async (req,res)=>{
  const id=Number(req.params.id);
  if (!Number.isSafeInteger(id)||id<1) return res.status(400).json({detail:"Invalid project ID"});
  try {
    const project=await require("../models/Project").findOneAndUpdate(
      {id,approval_status:"pending",analysis_status:{$nin:["analyzing","failed"]}},
      {$set:{approval_status:"approved",is_active:true,updated_at:new Date()}},
      {new:true}
    ).select("id name project_code approval_status is_active -_id");
    if (!project) return res.status(409).json({detail:"Project is already approved or its analysis has not completed successfully."});
    res.json(project);
  } catch {
    res.status(500).json({detail:"Could not approve project"});
  }
});
// Only Super Admin can assign administrative privileges or an application.
router.patch("/users/:id/access", requireAdmin, async (req,res)=>{
  try {
    const id=Number(req.params.id), {project_id}=req.body || {};
    if (!Number.isSafeInteger(id)||id<1||!(project_id===null||Number.isSafeInteger(project_id)&&project_id>0)) return res.status(400).json({detail:"Invalid access settings"});
    if(project_id!==null&&!await require("../models/Project").exists({id:project_id,is_active:true})) return res.status(400).json({detail:"Select an active project"});
    const user=await User.findOneAndUpdate({id,role:{$in:["admin","client","user"]}},{$set:{role:"user",project_id}},{new:true}).select(profileFields);
    if(!user) return res.status(404).json({detail:"Editable account not found"});
    res.json(user);
  } catch {res.status(500).json({detail:"Could not update user access"});}
});
router.delete("/users/:id", requireAdmin, async (req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({detail:"Invalid user ID"});
  try {
    const account={id,role:{$in:["admin","client","user"]}};
    if(!await User.exists(account)) return res.status(404).json({detail:"Deletable account not found"});
    if(await require("../models/Project").exists({owner_user_id:id})) {
      return res.status(409).json({detail:"Transfer this user's projects to another owner before deleting the account."});
    }
    const result=await User.deleteOne(account);
    if(!result.deletedCount) return res.status(404).json({detail:"Deletable account not found"});
    res.status(204).end();
  } catch {
    res.status(500).json({detail:"Could not delete user"});
  }
});
// Global diagnostics and message history are restricted to Super Admin.
router.get('/ai-diagnostics', requireAdmin, async (req,res)=>{
 const axios=require('axios');
 const probe=async(url)=>{try{return (await axios.get(url,{timeout:3000,proxy:false})).data;}catch{return null;}};
 try {
 const [nlp,llm,knowledge]=await Promise.all([probe((process.env.PYTHON_NLP_URL||'http://127.0.0.1:8001')+'/health'),probe('http://127.0.0.1:8002/health'),require('../models/ProjectKnowledge').countDocuments({})]);
 res.json({provider:'local',nlp:nlp?.status==='ok',nltk:nlp?.nltk_version||null,rag:{method:'Keyword passage retrieval',knowledge_items:knowledge},llm:{reachable:!!llm,ready:llm?.ready===true,model:llm?.model||null,transformers:llm?.transformers||null,torch:llm?.torch||null,device:llm?.device||null}});
 }catch{res.status(500).json({detail:'Diagnostics unavailable'});}
});
router.get("/global-chat-history/projects", requireAdmin, async (req,res)=>{
  try {
    const projects=await require("../models/Project").find().select("id name -_id").sort({name:1}).lean();
    res.json(projects);
  } catch {
    res.status(500).json({detail:"Project filters unavailable"});
  }
});
router.get("/my-chat-history/projects", authenticateToken, async (req,res)=>{
  if (!Number.isSafeInteger(req.user.user_id) || req.user.user_id < 1) return res.status(403).json({detail:"User account required"});
  try {
    const projects=await require("../models/ChatMessage").aggregate([
      {$match:{user_id:req.user.user_id}},
      {$sort:{created_at:-1}},
      {$group:{_id:"$project_id",name:{$first:"$project_name"}}},
      {$sort:{name:1}},
      {$project:{_id:0,id:"$_id",name:1}},
    ]);
    res.set("Cache-Control","no-store").json(projects);
  } catch {
    res.status(500).json({detail:"Project filters unavailable"});
  }
});

router.get("/my-chat-history", authenticateToken, (req,res)=>{
  if (!Number.isSafeInteger(req.user.user_id) || req.user.user_id < 1) return res.status(403).json({detail:"User account required"});
  return sendChatHistory(req,res,{user_id:req.user.user_id});
});
router.get("/global-chat-history", requireAdmin, (req,res)=>sendChatHistory(req,res,{}));
async function sendChatHistory(req,res,filter){
  const page=Math.max(1, Math.min(10000, parseInt(req.query.page,10)||1));
  if(req.query.projectId!==undefined){
    const id=Number(req.query.projectId);
    if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({detail:"Invalid project ID"});
    filter.project_id=id;
  }
  if(req.query.days!==undefined){
    const days=Number(req.query.days);
    if(![7,30,90].includes(days)) return res.status(400).json({detail:"Invalid date range"});
    filter.created_at={$gte:new Date(Date.now()-days*86400000)};
  }
  const query=typeof req.query.q==="string" ? req.query.q.trim().slice(0,120) : "";
  if(query){
    const escaped=query.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const match={$regex:escaped,$options:"i"};
    filter.$or=[{content:match},{project_name:match},{project_code:match}];
  }
  try {
    const Message=require("../models/ChatMessage");
    const [total,messages]=await Promise.all([
      Message.countDocuments(filter),
      Message.find(filter).select("id user_id project_id project_name role content created_at status -_id")
        .sort({created_at:-1,_id:-1}).skip((page-1)*50).limit(50).lean()
    ]);
    res.set("Cache-Control","no-store").json({page,total,messages});
  } catch {
    res.status(500).json({detail:"History unavailable"});
  }
}
module.exports = { router, ensureSuperAdmin };
