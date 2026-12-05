const express = require("express");
const axios = require("axios");
const Project = require("../models/Project");
const Endpoint = require("../models/Endpoint");
const Intent = require("../models/Intent");
const ProjectAnalysis = require("../models/ProjectAnalysis");
const ProjectKnowledge = require("../models/ProjectKnowledge");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");
const { getNextSequence } = require("../models/Counter");
const { authenticateToken, requireAdmin, optionalAuth, requireWorkspace, requireProjectOwner, ownerFilter } = require("../middleware/auth");
const { encrypt, maskDatabaseUri } = require("../services/cryptoService");
const { analyzeProject, syncProjectProfileWithNLP } = require("../services/projectAnalyzer");
const {
  listProjectKnowledge,
  addKnowledgeItem,
  updateKnowledgeItem,
  deleteKnowledgeItem,
  checkKnowledgeStaleness,
} = require("../services/knowledgeService");

const { validateResources } = require("../universal/planner");
const { runDatabase } = require("../universal/database");
const { usableProjects, projectAccessFilter } = require("../services/projectAccess");

const router = express.Router();

function sanitizeProject(projectDoc) {
  if (!projectDoc) return null;
  const obj = projectDoc.toObject ? projectDoc.toObject() : { ...projectDoc };
  if (obj.db_config && obj.db_config.encrypted_uri) {
    delete obj.db_config.encrypted_uri;
  }
  return obj;
}

// GET /api/projects - List all projects
router.get("/", requireWorkspace, async (req, res) => {
  try {
    const projects = await Project.find(ownerFilter(req.user)).sort({ created_at: -1 });
    res.json(projects.map(sanitizeProject));
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// Minimal project catalog for the signed-in chat workspace.
router.get("/chat-options", authenticateToken, async (req, res) => {
  const filter = { ...usableProjects, ...(req.user.role !== "super_admin" ? projectAccessFilter(req.user) : {}) };
  try {
    const projects = await Project.find(filter)
      .select("id name project_code db_access_enabled -_id")
      .sort({ name: 1 });
    res.json(projects);
  } catch {
    res.status(500).json({ detail: "Could not load chat applications." });
  }
});

const statusFields = "id name project_code is_active approval_status reviewed_at review_note owner_user_id updated_at -_id";
const reviewDetailFields = "description created_at integration_mode analysis_status db_access_enabled db_config.db_type db_config.db_name metadata.universal.resources.source";
const workspaceAccounts = { role: { $in: ["admin", "client", "user"] }, is_active: true };
const assignmentFields = "id username full_name email project_id project_permissions -_id";
const developmentTypes = ["Software Development", "Web Development"];
const targetPlatforms = ["Windows", "Web", "Cross-Platform"];
const databaseTypes = ["mongodb", "postgresql", "mysql", "mssql", "sqlite", "supabase"];

function canManageAssignment(user, action) {
  const permissions = user.project_permissions;
  if (!user.project_id || permissions?.project_id !== user.project_id) return false;
  return action === "view" ? permissions.edit === true || permissions.delete === true : permissions[action] === true;
}

function managerFilter(user, action = "view") {
  if (user.role === "super_admin") return {};
  if (!["admin", "client", "user"].includes(user.role) || !(user.user_id > 0)) return null;
  const owner = ownerFilter(user);
  if (!canManageAssignment(user, action)) return owner;
  return { $or: [owner, { id: user.project_id, ...usableProjects }] };
}

function managementActions(user, project) {
  if (project.approval_status === "rejected") return { can_edit: false, can_delete: false };
  const managesAll = user.role === "super_admin" || user.user_id === project.owner_user_id;
  return {
    can_edit: managesAll || (project.id === user.project_id && canManageAssignment(user, "edit")),
    can_delete: managesAll || (project.id === user.project_id && canManageAssignment(user, "delete")),
  };
}

function validRegistrationSettings({ development_type, target_platform, is_active }) {
  return (development_type === undefined || developmentTypes.includes(development_type)) &&
    (target_platform === undefined || targetPlatforms.includes(target_platform)) &&
    (is_active === undefined || typeof is_active === "boolean");
}

router.get("/management", authenticateToken, async (req, res, next) => {
  const scope = managerFilter(req.user);
  if (!scope) return res.status(403).json({ detail: "Workspace account required." });
  try {
    const projects = await Project.find(scope).select(statusFields).sort({ updated_at: -1 }).lean();
    res.set("Cache-Control", "no-store").json(projects);
  } catch (error) { next(error); }
});

router.get("/:id/registration", authenticateToken, async (req, res, next) => {
  const scope = managerFilter(req.user);
  if (!scope) return res.status(403).json({ detail: "Workspace account required." });
  const projectId = Number(req.params.id);
  if (!Number.isSafeInteger(projectId) || projectId < 1) return res.status(400).json({ detail: "Invalid application ID." });
  try {
    const project = await Project.findOne({ id: projectId, ...scope }).lean();
    if (!project) return res.status(404).json({ detail: "Application not found." });
    const { id, name, project_code, description, development_type, target_platform, base_url, health_path,
      auth_type, auth_config, db_access_enabled, db_config, is_active, approval_status, review_note,
      reviewed_at, created_at, updated_at, integration_mode, analysis_status, created_by } = project;
    const resources = project.metadata?.universal?.resources;
    const databaseResources = Array.isArray(resources) ? resources.filter(resource => resource?.source === "database") : [];
    res.set("Cache-Control", "no-store").json({
      id, name, project_code, description, development_type, target_platform, base_url, health_path,
      auth_type, db_access_enabled, is_active, approval_status, review_note, reviewed_at, created_at, updated_at,
      integration_mode, analysis_status, created_by, ...managementActions(req.user, project),
      auth_config: {
        header_name: auth_config?.header_name,
        has_token: Boolean(auth_config?.token || auth_config?.bearer_token),
        has_api_key: Boolean(auth_config?.api_key || auth_config?.apiKey),
      },
      db_config: db_config && { db_type: db_config.db_type, db_name: db_config.db_name, has_connection: Boolean(db_config.encrypted_uri) },
      metadata: { universal: { resources: databaseResources } },
    });
  } catch (error) { next(error); }
});

function reviewDetails(project, includeDatabaseName) {
  const resources = project.metadata?.universal?.resources;
  const sources = Array.isArray(resources) ? resources : [];
  return {
    description: project.description ?? null,
    created_at: project.created_at ?? null,
    integration_mode: project.integration_mode ?? null,
    analysis_status: project.analysis_status ?? null,
    database: {
      enabled: project.db_access_enabled === true,
      type: project.db_access_enabled ? project.db_config?.db_type ?? null : null,
      name: project.db_access_enabled && includeDatabaseName ? project.db_config?.db_name ?? null : null,
      resources: sources.filter(resource => resource?.source === "database").length,
    },
    api_resources: sources.filter(resource => resource?.source === "api").length,
  };
}

router.get("/application-status", requireWorkspace, async (req, res, next) => {
  try {
    const projects = await Project.find(projectAccessFilter(req.user))
      .select(`${statusFields} ${reviewDetailFields}`).sort({ updated_at: -1 }).lean();
    res.set("Cache-Control", "no-store").json(projects.map(project => {
      const { id, name, project_code, is_active, approval_status, reviewed_at, review_note, updated_at } = project;
      const owned = project.owner_user_id === req.user.user_id;
      return { id, name, project_code, is_active, approval_status, reviewed_at, review_note, updated_at, owned, ...reviewDetails(project, owned) };
    }));
  } catch (error) { next(error); }
});

router.get("/approvals", requireAdmin, async (req, res, next) => {
  try {
    const projects = await Project.find().select(`${statusFields} ${reviewDetailFields} created_by reviewed_by`).sort({ updated_at: -1 }).lean();
    const ids = [...new Set(projects.flatMap(project => [project.owner_user_id, project.reviewed_by]).filter(Boolean))];
    const people = await User.find({ id: { $in: ids } }).select("id username full_name -_id").lean();
    const names = new Map(people.map(person => [person.id, person.full_name || person.username]));
    res.set("Cache-Control", "no-store").json(projects.map(project => {
      const { id, name, project_code, is_active, approval_status, reviewed_at, review_note, owner_user_id, updated_at, created_by } = project;
      return {
        id, name, project_code, is_active, approval_status, reviewed_at, review_note, owner_user_id, updated_at, created_by,
        ...reviewDetails(project, true),
        owner_name: names.get(owner_user_id) ?? null,
        reviewer_name: names.get(project.reviewed_by) ?? null,
      };
    }));
  } catch (error) { next(error); }
});

router.patch("/:id/approval", requireAdmin, async (req, res, next) => {
  const id = Number(req.params.id);
  const { status, note = "" } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1 || !["approved", "rejected"].includes(status) || typeof note !== "string" || note.length > 500) {
    return res.status(400).json({ detail: "Invalid application review." });
  }
  if (status === "rejected" && !note.trim()) {
    return res.status(400).json({ detail: "Enter a reason for rejecting this application." });
  }
  try {
    const now = new Date();
    const project = await Project.findOneAndUpdate({ id }, { $set: {
      approval_status: status, reviewed_by: req.user.user_id, reviewed_at: now,
      review_note: note.trim(), updated_at: now,
    } }, { new: true }).select(statusFields);
    if (!project) return res.status(404).json({ detail: "Application not found." });
    res.json(project);
  } catch (error) { next(error); }
});

router.get("/:id/assigned-users", requireAdmin, async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ detail: "Invalid application ID." });
  try {
    if (!await Project.exists({ id })) return res.status(404).json({ detail: "Application not found." });
    const term = String(req.query.search || "").trim().slice(0, 100);
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filter = term ? { $or: ["username", "full_name", "email"].map(field => ({
      [field]: { $regex: escaped, $options: "i" },
    })) } : {};
    const [assigned, candidates] = await Promise.all([
      User.find({ ...workspaceAccounts, project_id: id }).select(assignmentFields).sort({ username: 1 }).lean(),
      User.find({ ...workspaceAccounts, ...filter, project_id: { $ne: id } }).select(assignmentFields).sort({ username: 1 }).limit(50).lean(),
    ]);
    res.set("Cache-Control", "no-store").json({ assigned, candidates });
  } catch (error) { next(error); }
});

// POST /api/projects/register - Register a project manually
router.post("/register", requireWorkspace, async (req, res) => {
  try {
    if (!validRegistrationSettings(req.body || {})) return res.status(400).json({ detail: "Invalid registration settings." });
    const {
      name,
      project_code,
      description,
      base_url,
      health_path,
      auth_type,
      auth_config,
      integration_mode,
      allowed_domains,
      enable_mutating_actions,
      require_action_confirmation,
      db_access_enabled,
      db_config,
      database_resources,
      endpoints,
      intents,
    } = req.body;

    if (!name || !project_code) {
      return res.status(400).json({ detail: "name and project_code are required." });
    }

    const cleanCode = project_code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,62}$/.test(cleanCode) || ["ASK","ANALYZE","COMPLETE","CONFIRM","HISTORY","CLEAR","SESSION"].includes(cleanCode)) return res.status(400).json({detail:"Invalid or reserved project code"});
    const cleanSlug = cleanCode.toLowerCase();
    const resolvedBaseUrl = (base_url || "http://localhost:8000").trim().replace(/\/+$/, "");
    const defaultEndpointPath = health_path ? health_path.trim() : `/api/${cleanSlug}`;

    const existing = await Project.findOne({ project_code: cleanCode });
    if (existing) {
      return res.status(409).json({ detail: `Project code '${project_code}' already exists.` });
    }

    const resolvedAuthType = auth_type === "none" && auth_config === null
      ? "none"
      : auth_type && auth_type !== "none" ? auth_type : "bearer_and_api_key";
    const generatedBearer = ["bearer", "bearer_and_api_key"].includes(resolvedAuthType)
      ? auth_config?.token || `bearer_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`
      : undefined;
    const generatedApiKey = ["api_key", "bearer_and_api_key"].includes(resolvedAuthType)
      ? auth_config?.api_key || `key_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`
      : undefined;
    const resolvedHeaderName = auth_config?.header_name || "X-API-Key";

    const resolvedAuthConfig = {
      token: generatedBearer,
      api_key: generatedApiKey,
      header_name: resolvedHeaderName,
    };

    const hasDbAccess = Boolean(db_access_enabled);
    let resolvedDbConfig = null;
    if (hasDbAccess && !db_config) {
      return res.status(400).json({ detail: "Provide the project database connection." });
    }
    if (hasDbAccess) {
      const rawUri = db_config.db_uri || db_config.uri || "";
      if (!rawUri || !["mongodb","postgresql","mysql","mssql","sqlite","supabase"].includes(db_config.db_type || "mongodb")) return res.status(400).json({detail:"Valid supported database type and connection required"});
      resolvedDbConfig = {
        db_type: db_config.db_type || "mongodb",
        encrypted_uri: rawUri ? encrypt(rawUri) : null,
        masked_uri: rawUri ? maskDatabaseUri(rawUri) : null,
        db_name: db_config.db_name || null,
        configured_at: new Date(),
      };
    }

    let resources;
    try {
      resources = validateResources(database_resources ?? []);
      if (resources.some(resource => resource.source !== "database") || (!hasDbAccess && resources.length)) {
        return res.status(400).json({ detail: "Registration accepts database resources only for database-enabled projects." });
      }
    } catch (error) {
      return res.status(400).json({ detail: error.message });
    }
    if (resources.length) {
      try {
        await runDatabase({ db_access_enabled: true, db_config: resolvedDbConfig }, {
          resource: resources[0], operation: "list",
        });
      } catch {
        return res.status(400).json({ detail: "Could not read the first approved database resource. Check the connection, schema, fields, and permissions." });
      }
    }

    const projectId = await getNextSequence("project");
    const project = new Project({
      id: projectId,
      name: name.trim(),
      development_type: req.body.development_type,
      target_platform: req.body.target_platform,
      project_code: cleanCode,
      description: description ? description.trim() : `The ${name.trim()} application API service`,
      base_url: resolvedBaseUrl,
      health_path: defaultEndpointPath,
      auth_type: resolvedAuthType,
      auth_config: resolvedAuthConfig,
      integration_mode: integration_mode || "MODE_B_DIRECT_API",
      allowed_domains: allowed_domains || ["localhost", "127.0.0.1", "0.0.0.0"],
      enable_mutating_actions: false,
      require_action_confirmation: require_action_confirmation !== undefined ? require_action_confirmation : true,
      db_access_enabled: hasDbAccess,
      db_config: resolvedDbConfig,
      metadata: { universal: { resources, website_paths: [] } },
      company_name: "Universal Platform",
      owner_user_id: Number(req.user.user_id),
      approval_status: "pending",
      created_by: req.user?.username || "admin",
      is_active: req.body.is_active ?? true,
    });
    await project.save();

    // Default approved primary endpoint
    const createdEndpoints = [];
    if (Array.isArray(endpoints) && endpoints.length > 0) {
      for (const ep of endpoints) {
        const epId = await getNextSequence("endpoint");
        const newEp = new Endpoint({
          id: epId,
          project_id: projectId,
          name: ep.name || `${project.name} API`,
          path: ep.path || defaultEndpointPath,
          http_method: (ep.http_method || "GET").toUpperCase(),
          description: ep.description || null,
          expected_params: ep.expected_params || [],
          auth_required: ep.auth_required !== undefined ? ep.auth_required : true,
          is_approved: ep.is_approved !== undefined ? ep.is_approved : true,
          is_mutating: ep.is_mutating || ["POST", "PUT", "DELETE"].includes((ep.http_method || "").toUpperCase()),
          is_active: true,
        });
        await newEp.save();
        createdEndpoints.push(newEp);
      }
    } else {
      const epId = await getNextSequence("endpoint");
      const singleEp = new Endpoint({
        id: epId,
        project_id: projectId,
        name: `${project.name} Data API`,
        path: defaultEndpointPath,
        http_method: "GET",
        description: `Primary API endpoint for ${project.name}`,
        expected_params: [
          { name: "accessKey", type: "string", required: false, description: "Project API Key" },
        ],
        auth_required: true,
        is_approved: true,
        is_mutating: false,
        timeout_seconds: 15,
        is_active: true,
      });
      await singleEp.save();
      createdEndpoints.push(singleEp);
    }

    // Default primary intent
    const createdIntents = [];
    if (Array.isArray(intents) && intents.length > 0) {
      for (const it of intents) {
        const itId = await getNextSequence("intent");
        const newIt = new Intent({
          id: itId,
          project_id: projectId,
          endpoint_id: it.endpoint_id || (createdEndpoints[0] ? createdEndpoints[0].id : null),
          intent_name: it.intent_name,
          sample_utterances: it.sample_utterances || [],
          keywords: it.keywords || [],
          parameter_mappings: it.parameter_mappings || [],
        });
        await newIt.save();
        createdIntents.push(newIt);
      }
    } else if (createdEndpoints.length > 0) {
      const cleanName = project.name.replace(/[^a-zA-Z0-9]/g, "");
      const lowerName = project.name.toLowerCase();
      const lowerCode = project.project_code.toLowerCase();

      const ep = createdEndpoints[0];
      const itId = await getNextSequence("intent");
      const unifiedIntent = new Intent({
        id: itId,
        project_id: projectId,
        endpoint_id: ep.id,
        intent_name: `${cleanName}DataCheck`,
        description: `Check data, status, and execute operations for ${project.name}`,
        primary_phrase: `check ${lowerName} data`,
        sample_utterances: [
          `show ${lowerName} data`,
          `check ${lowerName} status`,
          `show records for ${lowerName}`,
          `fetch ${lowerName} details`,
        ],
        keywords: [lowerName, lowerCode, "data", "status", "check", "query"],
        parameter_mappings: [],
        response_template: `{message}`,
        is_active: true,
      });
      await unifiedIntent.save();
      createdIntents.push(unifiedIntent);
    }

    // Initialize initial knowledge entry
    const kId = await getNextSequence("project_knowledge");
    await ProjectKnowledge.create({
      id: kId,
      project_id: projectId,
      category: "overview",
      title: `${project.name} Overview`,
      content: project.description,
      keywords: [project.name.toLowerCase(), project.project_code.toLowerCase(), "about"],
      source: "registration",
    });

    // Sync profile to Python NLP
    await syncProjectProfileWithNLP(project);

    await AuditLog.create({
      id: await getNextSequence("audit"),
      actor_type: "admin",
      actor_id: req.user?.user_id || 1,
      project_id: projectId,
      action: "project.create",
      status: "SUCCESS",
      details: { project_code: project.project_code },
    });

    res.status(201).json({
      ...sanitizeProject(project),
      endpoints: createdEndpoints,
      intents: createdIntents,
    });
  } catch (err) {
    console.error("Register project error:", err);
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/analyze - Upload ZIP, OpenAPI spec, docs, or base URL
router.post("/analyze", requireWorkspace, async (req, res) => {
  try {
    const {
      project_id,
      name,
      project_code,
      base_url,
      source_type, // "zip_upload" | "openapi_spec" | "docs_import" | "base_url_probe"
      zip_base64,
      spec_content,
      spec_format = "json",
      docs_text,
      docs_filename = "README.md",
      health_path,
      integration_mode,
    } = req.body;

    let targetProject = null;

    if (project_id) {
      targetProject = await Project.findOne({ id: Number(project_id), ...ownerFilter(req.user) });
      if (!targetProject) return res.status(404).json({ detail: "Project not found" });
    } else {
      if (!name || !project_code) {
        return res.status(400).json({ detail: "name and project_code are required when registering a new project." });
      }

      const cleanCode = project_code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,62}$/.test(cleanCode) || ["ASK","ANALYZE","COMPLETE","CONFIRM","HISTORY","CLEAR","SESSION"].includes(cleanCode)) return res.status(400).json({detail:"Invalid or reserved project code"});
      const existing = await Project.findOne({ project_code: cleanCode });
      if (existing) {
        if(Number(existing.owner_user_id)!==Number(req.user.user_id)) return res.status(409).json({detail:"Project code unavailable"});
        targetProject = existing;
      } else {
        const cleanSlug = cleanCode.toLowerCase();
        const pId = await getNextSequence("project");
        targetProject = new Project({
          id: pId,
          name: name.trim(),
          project_code: cleanCode,
          description: `Discovered and analyzed project: ${name.trim()}`,
          base_url: (base_url || "http://localhost:8000").trim().replace(/\/+$/, ""),
          health_path: health_path || `/api/${cleanSlug}`,
          auth_type: "bearer_and_api_key",
          auth_config: {
            token: `bearer_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`,
            api_key: `key_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`,
            header_name: "X-API-Key",
          },
          integration_mode: integration_mode || "MODE_B_DIRECT_API",
          owner_user_id: Number(req.user.user_id),
          approval_status: "pending",
      created_by: req.user?.username || "admin",
          is_active: true,
        });
        await targetProject.save();
      }
    }

    if (targetProject.approval_status === "rejected") {
      return res.status(409).json({ detail: "Reapprove this application before analyzing it again." });
    }
    const analysisResult = await analyzeProject({
      projectId: targetProject.id,
      sourceType: source_type || "openapi_spec",
      zipBase64: zip_base64,
      specContent: spec_content,
      specFormat: spec_format,
      docsText: docs_text,
      docsFilename: docs_filename,
      baseUrl: base_url || targetProject.base_url,
      healthPath: health_path || targetProject.health_path,
    });

    res.json({
      success: true,
      project: sanitizeProject(targetProject),
      ...analysisResult,
    });
  } catch (err) {
    console.error("Project analyze route error:", err);
    res.status(500).json({ detail: err.message });
  }
});

// GET /api/projects/:id/analysis - Get project analysis report
router.get("/:id/analysis", requireProjectOwner, async (req, res) => {
  try {
    const analysis = await ProjectAnalysis.findOne({ project_id: Number(req.params.id) });
    if (!analysis) {
      return res.json(null);
    }
    res.json(analysis);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/reanalyze - Re-trigger project analysis
router.post("/:id/reanalyze", requireProjectOwner, async (req, res) => {
  try {
    const project = await Project.findOne({ id: Number(req.params.id) });
    if (!project) return res.status(404).json({ detail: "Project not found" });

    const sourceType = req.body?.source_type || "base_url_probe";
    const result = await analyzeProject({
      projectId: project.id,
      sourceType,
      zipBase64: req.body?.zip_base64,
      specContent: req.body?.spec_content,
      specFormat: req.body?.spec_format || "json",
      docsText: req.body?.docs_text,
      baseUrl: project.base_url,
      healthPath: project.health_path,
    });

    res.json({ success: true, message: "Project re-analyzed successfully.", ...result });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// GET /api/projects/:id/knowledge - List knowledge base chunks
router.get("/:id/knowledge", requireProjectOwner, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const category = req.query.category || null;
    const items = await listProjectKnowledge(projectId, category);
    const staleness = await checkKnowledgeStaleness(projectId);

    res.json({
      project_id: projectId,
      total: items.length,
      staleness,
      items,
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/knowledge - Add a custom knowledge item
router.post("/:id/knowledge", requireProjectOwner, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { category, title, content, keywords } = req.body;

    if (!title || !content) {
      return res.status(400).json({ detail: "title and content are required." });
    }

    const created = await addKnowledgeItem(projectId, {
      category: category || "custom",
      title,
      content,
      keywords,
      source: "admin_manual",
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// PUT /api/projects/:id/knowledge/:knowledgeId - Update knowledge item
router.put("/:id/knowledge/:knowledgeId", requireProjectOwner, async (req, res) => {
  try {
    const updated = await updateKnowledgeItem(req.params.id, req.params.knowledgeId, req.body);
    if (!updated) return res.status(404).json({ detail: "Knowledge item not found" });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// DELETE /api/projects/:id/knowledge/:knowledgeId - Delete knowledge item
router.delete("/:id/knowledge/:knowledgeId", requireProjectOwner, async (req, res) => {
  try {
    const deleted = await deleteKnowledgeItem(req.params.id, req.params.knowledgeId);
    if (!deleted) return res.status(404).json({ detail: "Knowledge item not found" });
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/endpoints/:endpointId/approve - Approve or disapprove discovered endpoint
router.post("/:id/endpoints/:endpointId/approve", requireProjectOwner, async (req, res) => {
  try {
    const { is_approved = true } = req.body;
    const ep = await Endpoint.findOneAndUpdate(
      { id: Number(req.params.endpointId), project_id: Number(req.params.id) },
      { $set: { is_approved: Boolean(is_approved), updated_at: new Date() } },
      { new: true }
    );
    if (!ep) return res.status(404).json({ detail: "Endpoint not found" });
    res.json({ success: true, endpoint: ep });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// GET /api/projects/:id - Project detail
router.get("/:id", requireProjectOwner, async (req, res) => {
  try {
    const projId = Number(req.params.id);
    if (isNaN(projId)) {
      return res.status(400).json({ detail: "Invalid project ID" });
    }

    const project = await Project.findOne({ id: projId });
    if (!project) {
      return res.status(404).json({ detail: `Project with id ${projId} not found` });
    }

    const [endpoints, intents, analysis] = await Promise.all([
      Endpoint.find({ project_id: project.id }).catch(() => []),
      Intent.find({ project_id: project.id }).catch(() => []),
      ProjectAnalysis.findOne({ project_id: project.id }).catch(() => null),
    ]);

    const sanitized = sanitizeProject(project);

    res.json({
      ...(sanitized || {}),
      endpoints: (endpoints || []).map((e) => (e && e.toObject ? e.toObject() : e)),
      intents: (intents || []).map((i) => (i && i.toObject ? i.toObject() : i)),
      analysis: analysis && analysis.toObject ? analysis.toObject() : analysis,
    });
  } catch (err) {
    console.error(`Error loading project ${req.params.id}:`, err);
    res.status(500).json({ detail: err.message || "Failed to load project details" });
  }
});

// PUT /api/projects/:id - Update project
router.put("/:id", authenticateToken, async (req, res) => {
  try {
    const scope = managerFilter(req.user, "edit");
    if (!scope) return res.status(403).json({ detail: "Workspace account required." });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ detail: "Invalid application ID." });
    const filter = { id, ...scope };
    if (!validRegistrationSettings(req.body || {})) return res.status(400).json({ detail: "Invalid registration settings." });
    const current = await Project.findOne(filter);
    if (!current) return res.status(404).json({ detail: "Application not found." });
    if (current.approval_status === "rejected") return res.status(409).json({ detail: "Reapprove this application before editing." });
    const {
      name,
      description,
      base_url,
      health_path,
      auth_type,
      auth_config,
      integration_mode,
      allowed_domains,
      enable_mutating_actions,
      require_action_confirmation,
      llm_config,
      db_access_enabled,
      db_config,
      development_type,
      target_platform,
      is_active,
      database_resources,
    } = req.body;

    const updateSet = {
      name: name ? name.trim() : undefined,
      development_type,
      target_platform,
      is_active,
      description: description !== undefined ? description : undefined,
      base_url: base_url ? base_url.trim().replace(/\/+$/, "") : undefined,
      health_path: health_path !== undefined ? health_path : undefined,
      auth_type: auth_type || undefined,
      auth_config,
      integration_mode: integration_mode || undefined,
      allowed_domains: allowed_domains || undefined,
      enable_mutating_actions: false,
      require_action_confirmation: require_action_confirmation !== undefined ? require_action_confirmation : undefined,
      llm_config: llm_config !== undefined ? {provider: llm_config?.provider === "none" ? "none" : "local"} : undefined,
      updated_at: new Date(),
    };

    if (db_access_enabled !== undefined) {
      updateSet.db_access_enabled = Boolean(db_access_enabled);
      if (db_access_enabled && !db_config && !current.db_config?.encrypted_uri) {
        return res.status(400).json({ detail: "Provide the project database connection." });
      }
      if (db_access_enabled && db_config) {
        const rawUri = db_config.db_uri || db_config.uri;
        const type = db_config.db_type || "mongodb";
        if (!databaseTypes.includes(type) || (!rawUri && (!current.db_config?.encrypted_uri || current.db_config.db_type !== type))) {
          return res.status(400).json({ detail: "Provide a valid database connection when enabling access or changing the database type." });
        }
        if (rawUri) updateSet.db_config = {
          db_type: db_config.db_type || "mongodb",
          encrypted_uri: rawUri ? encrypt(rawUri) : undefined,
          masked_uri: rawUri ? maskDatabaseUri(rawUri) : undefined,
          db_name: db_config.db_name || undefined,
          updated_at: new Date(),
        };
        else {
          updateSet["db_config.db_name"] = db_config.db_name || null;
          updateSet["db_config.updated_at"] = new Date();
        }
      } else if (!db_access_enabled) {
        updateSet.db_config = null;
      }
    }

    if (database_resources !== undefined) {
      let resources;
      try {
        resources = validateResources(database_resources);
        if (resources.some(resource => resource.source !== "database") || (resources.length && !(db_access_enabled ?? current.db_access_enabled))) {
          throw new Error("Database resources require enabled database access.");
        }
      } catch (error) { return res.status(400).json({ detail: error.message }); }
      const existing = current.metadata?.universal?.resources;
      updateSet["metadata.universal.resources"] = [
        ...(Array.isArray(existing) ? existing.filter(resource => resource?.source !== "database") : []),
        ...resources,
      ];
    }

    if (req.body.preserve_credentials === true && auth_type) {
      const previous = current.auth_config;
      const bearer = ["bearer", "bearer_and_api_key"].includes(auth_type);
      const apiKey = ["api_key", "bearer_and_api_key"].includes(auth_type);
      const token = auth_config?.token || previous?.token || previous?.bearer_token;
      const key = auth_config?.api_key || previous?.api_key || previous?.apiKey;
      if ((bearer && !token) || (apiKey && !key)) return res.status(400).json({ detail: "Enter or generate the enabled project credentials." });
      updateSet.auth_config = bearer || apiKey ? {
        ...(bearer && { token }),
        ...(apiKey && { api_key: key, header_name: auth_config?.header_name || previous?.header_name || "X-API-Key" }),
      } : null;
    }

    const project = await Project.findOneAndUpdate(
      { ...filter, approval_status: { $ne: "rejected" } },
      { $set: updateSet },
      { new: true }
    );

    if (!project) {
      return res.status(404).json({ detail: "Project not found" });
    }

    if (req.body.preserve_credentials === true || req.user.user_id !== current.owner_user_id) return res.json({ id: project.id });
    res.json(sanitizeProject(project));
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// PATCH /api/projects/:id/status
router.patch("/:id/status", requireProjectOwner, async (req, res) => {
  try {
    const { is_active } = req.body;
    const project = await Project.findOneAndUpdate(
      { id: Number(req.params.id) },
      { $set: { is_active: !!is_active, updated_at: new Date() } },
      { new: true }
    );

    if (!project) {
      return res.status(404).json({ detail: "Project not found" });
    }

    res.json(project);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// Assign an existing client account to an active application.
router.post("/:id/assign-user", requireAdmin, async (req,res) => {
  try {
    const id = Number(req.params.id);
    const { user_id, user_ids, email, can_edit = false, can_delete = false } = req.body || {};
    if (typeof can_edit !== "boolean" || typeof can_delete !== "boolean") {
      return res.status(400).json({ detail: "Invalid assignment permissions." });
    }
    const bulk = user_ids !== undefined;
    if (bulk && (!Array.isArray(user_ids) || !user_ids.length || user_ids.length > 50 ||
      !user_ids.every(value => Number.isSafeInteger(value) && value > 0))) {
      return res.status(400).json({ detail: "Select between 1 and 50 valid users." });
    }
    const account = Number.isSafeInteger(user_id) && user_id > 0 ? { id: user_id } :
      typeof email === "string" && email.trim() ? { email: email.trim().toLowerCase() } : null;
    if (!Number.isSafeInteger(id) || id < 1 || (!bulk && !account)) return res.status(400).json({detail:"Application ID and workspace account required."});
    if (!await Project.exists({id,...usableProjects})) return res.status(409).json({detail:"Approve and activate the application before assigning it."});
    const update = { $set: { project_id: id, project_permissions: { project_id: id, edit: can_edit, delete: can_delete } } };
    if (bulk) {
      const ids = [...new Set(user_ids)];
      const filter = { ...workspaceAccounts, id: { $in: ids } };
      if (await User.countDocuments(filter) !== ids.length) return res.status(404).json({ detail: "One or more workspace accounts are unavailable." });
      const result = await User.updateMany(filter, update);
      return res.json({ assigned_count: result.matchedCount });
    }
    const user = await User.findOneAndUpdate({...workspaceAccounts,...account},update,{new:true}).select(assignmentFields);
    if (!user) return res.status(404).json({detail:"Active workspace account not found."});
    return res.json(user);
  } catch (err) { return res.status(500).json({detail:"Could not assign user"}); }
});

router.patch("/:id/assigned-users/:userId", requireAdmin, async (req, res, next) => {
  const id = Number(req.params.id), userId = Number(req.params.userId);
  const { can_edit, can_delete } = req.body || {};
  if (![id, userId].every(value => Number.isSafeInteger(value) && value > 0) ||
      typeof can_edit !== "boolean" || typeof can_delete !== "boolean") {
    return res.status(400).json({ detail: "Invalid assignment permissions." });
  }
  try {
    const user = await User.findOneAndUpdate({ ...workspaceAccounts, id: userId, project_id: id }, {
      $set: { project_permissions: { project_id: id, edit: can_edit, delete: can_delete } },
    }, { new: true }).select(assignmentFields);
    if (!user) return res.status(404).json({ detail: "Assigned user not found." });
    res.json(user);
  } catch (error) { next(error); }
});

router.delete("/:id/assigned-users/:userId", requireAdmin, async (req, res, next) => {
  const id = Number(req.params.id), userId = Number(req.params.userId);
  if (![id, userId].every(value => Number.isSafeInteger(value) && value > 0)) {
    return res.status(400).json({ detail: "Invalid application or user ID." });
  }
  try {
    await User.updateOne({ ...workspaceAccounts, id: userId, project_id: id }, { $set: { project_id: null }, $unset: { project_permissions: 1 } });
    res.status(204).end();
  } catch (error) { next(error); }
});

// DELETE /api/projects/:id
router.delete("/:id", authenticateToken, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isSafeInteger(projectId) || projectId < 1) return res.status(400).json({detail:"Invalid project ID"});

    const isSuperAdmin = req.user.role === "super_admin";
    const canOwnProjects = ["admin", "client", "user"].includes(req.user.role) && Number(req.user.user_id) > 0;
    if (!isSuperAdmin && !canOwnProjects) return res.status(403).json({detail:"Workspace account required"});

    const filter = { id: projectId, ...managerFilter(req.user, "delete") };
    const project = await Project.findOneAndUpdate({ ...filter, approval_status: { $ne: "rejected" } }, { $set: { is_active: false } });
    if (!project) {
      if (await Project.exists({ ...filter, approval_status: "rejected" })) {
        return res.status(409).json({ detail: "Reapprove this application before deleting." });
      }
      return isSuperAdmin
        ? res.status(404).json({detail:"Project not found"})
        : res.status(403).json({detail:"Project ownership required"});
    }

    await Endpoint.deleteMany({ project_id: projectId });
    await Intent.deleteMany({ project_id: projectId });
    await ProjectAnalysis.deleteMany({ project_id: projectId });
    await ProjectKnowledge.deleteMany({ project_id: projectId });
    await require("../models/IntegrationCredential").deleteMany({project_id:projectId});
    await require("../models/PendingAction").deleteMany({project_id:projectId});
    await User.updateMany({project_id:projectId}, {$set:{project_id:null}, $unset:{project_permissions:1}});
    await Project.deleteOne({id:projectId});

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/test-connection
router.post("/:id/test-connection", requireProjectOwner, async (req, res) => {
  try {
    const project = await Project.findOne({ id: Number(req.params.id) });
    if (!project) {
      return res.status(404).json({ detail: "Project not found" });
    }

    const testUrl = `${project.base_url}${project.health_path || "/health"}`;
    const startTime = Date.now();

    const headers = {
      Accept: "application/json",
      "User-Agent": "Universal-Chatbot-Platform/2.0",
    };
    if (project.auth_type === "bearer" || project.auth_type === "bearer_and_api_key" || project.auth_config?.token) {
      const token = project.auth_config?.token || project.auth_config?.bearer_token;
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    if (project.auth_type === "api_key" || project.auth_type === "bearer_and_api_key" || project.auth_config?.api_key) {
      const apiKey = project.auth_config?.api_key || project.auth_config?.apiKey;
      const headerName = project.auth_config?.header_name || "X-API-Key";
      if (apiKey) headers[headerName] = apiKey;
    }

    try {
      const response = await axios.get(testUrl, {
        headers,
        timeout: 6000,
        validateStatus: () => true,
      });
      const latencyMs = Date.now() - startTime;
      res.json({
        reachable: response.status >= 200 && response.status < 400,
        status_code: response.status,
        latency_ms: latencyMs,
        tested_url: testUrl,
        auth_type: project.auth_type,
        auth_sent: project.auth_type !== "none",
        message:
          response.status >= 200 && response.status < 400
            ? "Service healthy and reachable."
            : `Status code ${response.status}`,
      });
    } catch (testErr) {
      res.json({
        reachable: false,
        status_code: null,
        latency_ms: null,
        tested_url: testUrl,
        message: testErr.message,
      });
    }
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/credentials
router.post("/:id/credentials", requireProjectOwner, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { username, password, description } = req.body;

    const project = await Project.findOne({ id: projectId });
    if (!project) {
      return res.status(404).json({ detail: "Project not found" });
    }

    const user = new User({
      id: await getNextSequence("user"),
      username: username.trim(),
      email: `${username.trim()}@client.project`,
      password_hash: await require("bcryptjs").hash(password, 10),
      role: "client",
      project_id: projectId,
      is_active: true,
    });
    await user.save();

    res.status(201).json({
      id: user.id,
      project_id: projectId,
      username: user.username,
      description,
      is_active: true,
      created_at: user.created_at,
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

module.exports = router;
