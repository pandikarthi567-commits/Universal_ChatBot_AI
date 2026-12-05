const jwt = require("jsonwebtoken");
const { usableProjects } = require("../services/projectAccess");

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    const apiKey = req.headers["x-api-key"] || req.headers["api-key"];

    // 1. If JWT is provided, try verifying it
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded && decoded.token_type !== "refresh") {
          const user = await require("../models/User").findOne({id:decoded.user_id,is_active:true}).select("id username role project_id project_permissions");
          if (!user) return res.status(401).json({detail:"Account is no longer active"});
          req.user = {...decoded, username:user.username, role:user.role, project_id:user.project_id || null, project_permissions:user.project_permissions};
          return next();
        }
      } catch (jwtErr) {
        // Token is not a valid JWT (it might be a project-level bearer token or api key)
      }

      // Check if token matches a project's bearer token or API key
      try {
        const Project = require("../models/Project");
        const proj = await Project.findOne({
          $or: [
            { "auth_config.bearer_token": token },
            { "auth_config.token": token },
            { "auth_config.bearerToken": token },
            { "auth_config.api_key": token },
            { "auth_config.apiKey": token },
          ],
          ...usableProjects,
        });
        if (proj) {
          req.user = {
            user_id: -Number(proj.id),
            username: `bearer_${proj.project_code.toLowerCase()}`,
            role: "user",
            project_id: proj.id,
          };
          return next();
        }
      } catch {}
    }

    // 2. If API Key is provided, check project API key
    if (apiKey) {
      try {
        const Project = require("../models/Project");
        const proj = await Project.findOne({
          $or: [
            { "auth_config.api_key": apiKey },
            { "auth_config.apiKey": apiKey },
            { "auth_config.bearer_token": apiKey },
            { "auth_config.token": apiKey },
          ],
          ...usableProjects,
        });
        if (proj) {
          req.user = {
            user_id: -Number(proj.id),
            username: `apikey_${proj.project_code.toLowerCase()}`,
            role: "user",
            project_id: proj.id,
          };
          return next();
        }
      } catch {}
    }

    return res.status(401).json({ detail: "Not authenticated. Provide 'Authorization: Bearer <token>' or 'X-API-Key: <key>'." });
  } catch (err) {
    return next(err);
  }
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      req.user = null;
    } else {
      req.user = decoded;
    }
    next();
  });
}

function requireAdmin(req, res, next) {
  Promise.resolve(
    authenticateToken(req, res, () => {
      if (req.user && req.user.role === "super_admin") {
        next();
      } else {
        return res.status(403).json({ detail: "Super Admin privileges required" });
      }
    })
  ).catch(next);
}

function requireWorkspace(req,res,next) {
  return authenticateToken(req,res,()=>{
    if (!['admin','client','user'].includes(req.user.role) || !(Number(req.user.user_id)>0)) return res.status(403).json({detail:'Workspace account required'});
    return next();
  });
}
function ownerFilter(user) { return {owner_user_id:Number(user.user_id)}; }
function requireProjectOwner(req,res,next) {
  return requireWorkspace(req,res,async()=>{
    try {
      const id=Number(req.params.projectId ?? req.params.id);
      if (!Number.isSafeInteger(id)||id<1) return res.status(403).json({detail:'Project ownership required'});
      const project = await require('../models/Project').findOne({id,...ownerFilter(req.user)}).select('approval_status');
      if (!project) return res.status(403).json({detail:'Project ownership required'});
      if (project.approval_status === 'rejected' && !['GET', 'HEAD'].includes(req.method)) {
        return res.status(409).json({detail:'Reapprove this application before changing its configuration.'});
      }
      next();
    } catch(e) {next(e);}
  });
}
function canChat(user,project) { return user.role!=='super_admin' && (Number(user.project_id)===project.id || (Number(user.user_id)>0 && Number(project.owner_user_id)===Number(user.user_id))); }
module.exports = {
  requireWorkspace, requireProjectOwner, ownerFilter, canChat,
  authenticateToken,
  optionalAuth,
  requireAdmin,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
};
