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
const { discoverSchema, runDatabase } = require("../universal/database");

const router = express.Router();

function sanitizeProject(projectDoc) {
  if (!projectDoc) return null;
  const obj = projectDoc.toObject ? projectDoc.toObject() : { ...projectDoc };
  if (obj.db_config) {
    const { db_type, db_name, masked_uri, db_uri, uri, encrypted_uri } = obj.db_config;
    obj.db_config = {db_type,db_name,masked_uri:maskDatabaseUri(db_uri||uri||masked_uri) || (encrypted_uri?"•••••• (connection configured)":null)};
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
  const filter = { is_active: true, approval_status:{$ne:"pending"} };
  if (req.user.role !== "super_admin") {
    filter.$or = [{id:Number(req.user.project_id)||-1}, ...(Number(req.user.user_id)>0?[ownerFilter(req.user)]:[])];
  }
  try {
    const projects = await Project.find(filter)
      .select("id name project_code db_access_enabled -_id")
      .sort({ name: 1 });
    res.json(projects);
  } catch {
    res.status(500).json({ detail: "Could not load chat applications." });
  }
});

// POST /api/projects/register - Register a project manually
router.post("/register", requireWorkspace, async (req, res) => {
  try {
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
      project_answer_text,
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

    const generatedBearer = auth_config?.token || `bearer_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`;
    const generatedApiKey = auth_config?.api_key || `key_${cleanSlug}_${require("crypto").randomBytes(32).toString("hex")}`;
    const resolvedHeaderName = auth_config?.header_name || "X-API-Key";

    const resolvedAuthConfig = {
      token: generatedBearer,
      api_key: generatedApiKey,
      header_name: resolvedHeaderName,
    };
    const resolvedAuthType = (auth_type && auth_type !== "none") ? auth_type : "bearer_and_api_key";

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

    if (project_answer_text != null && (typeof project_answer_text !== "string" || project_answer_text.length > 6000)) {
      return res.status(400).json({ detail: "Project answer text can contain up to 6000 characters." });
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
      metadata: { universal: { resources, website_paths: [], answer_text: project_answer_text?.trim() || "" } },
      company_name: "Universal Platform",
      owner_user_id: Number(req.user.user_id),
      created_by: req.user?.username || "admin",
      approval_status: "pending",
      is_active: false,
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
      source_type = "openapi_spec", // "zip_upload" | "openapi_spec" | "docs_import" | "base_url_probe"
      zip_base64,
      spec_content,
      spec_format = "json",
      docs_text,
      docs_filename = "README.md",
      health_path,
      integration_mode,
    } = req.body;

    const sources={zip_upload:zip_base64,openapi_spec:spec_content,docs_import:docs_text,base_url_probe:base_url};
    if (!Object.hasOwn(sources,source_type) || typeof sources[source_type]!=="string" || !sources[source_type].trim()) {
      return res.status(400).json({detail:"Provide a valid analysis source."});
    }
    if (base_url) {
      try {
        const url=new URL(base_url);
        if (!["http:","https:"].includes(url.protocol) || url.username || url.password) throw new Error();
      } catch {
        return res.status(400).json({detail:"Enter a valid HTTP or HTTPS base URL without credentials."});
      }
    }

    let targetProject = null;

    if (project_id) {
      targetProject = await Project.findOne({ id: Number(project_id), ...ownerFilter(req.user) });
      if (!targetProject) return res.status(404).json({ detail: "Project not found" });
    } else {
      if (typeof name!=="string" || !name.trim() || typeof project_code!=="string") {
        return res.status(400).json({ detail: "name and project_code are required when registering a new project." });
      }

      const cleanCode = project_code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,62}$/.test(cleanCode) || ["ASK","ANALYZE","COMPLETE","CONFIRM","HISTORY","CLEAR","SESSION"].includes(cleanCode)) return res.status(400).json({detail:"Invalid or reserved project code"});
      const existing = await Project.findOne({ project_code: cleanCode });
      if (existing) {
        if(Number(existing.owner_user_id)!==Number(req.user.user_id)) return res.status(409).json({detail:"Project code unavailable"});
        if (existing.analysis_status !== "failed") return res.status(409).json({detail:"This project code is already registered. Open the existing application to reanalyze it."});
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
      created_by: req.user?.username || "admin",
          approval_status: "pending",
          is_active: false,
        });
        await targetProject.save();
      }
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

    const analyzedProject=await Project.findOne({id:targetProject.id,...ownerFilter(req.user)});
    res.json({
      success: true,
      project: sanitizeProject(analyzedProject),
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
router.get("/:id/database-schema", requireProjectOwner, async (req,res)=>{
  try {
    if (!await Project.exists({id:Number(req.params.id),approval_status:{$ne:"pending"}})) {
      return res.status(403).json({detail:"Super Admin approval required."});
    }
    const project=await Project.findOne({id:Number(req.params.id),...ownerFilter(req.user)}).lean();
    if (!project?.db_access_enabled) return res.status(404).json({detail:"Database access is not enabled."});
    if (project.db_config?.db_type === "mssql") {
      return res.status(501).json({detail:"Automatic SQL Server discovery is unavailable. Approved resources are listed below."});
    }
    const resources=await discoverSchema(project,{strict:true});
    res.set("Cache-Control","no-store").json(resources.filter(item=>!item.is_sensitive).map(({table,schema,fields,field_types})=>({table,schema,fields,field_types})));
  } catch {
    res.status(502).json({detail:"Could not discover schema. Check the database name, connection, and read permissions."});
  }
});

router.get("/:id/database-preview/:resource", requireProjectOwner, async (req,res)=>{
  try {
    if (!await Project.exists({id:Number(req.params.id),approval_status:{$ne:"pending"}})) {
      return res.status(403).json({detail:"Super Admin approval required."});
    }
    const project=await Project.findOne({id:Number(req.params.id),...ownerFilter(req.user)}).lean();
    if(!project?.db_access_enabled) return res.status(404).json({detail:"Database access is not enabled for this application."});
    const definition=project.metadata?.universal?.resources?.find(item=>item?.source==="database" && item.name===req.params.resource);
    if(!definition) return res.status(404).json({detail:"Approved database resource not found."});
    const [resource]=validateResources([definition]);
    const {rows,limit}=await runDatabase(project,{resource,operation:"list"});
    res.set("Cache-Control","no-store").json({fields:resource.fields,rows,limit});
  } catch {
    res.status(502).json({detail:"Could not read this database resource. Check the connection and approved schema in Data Sources."});
  }
});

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
router.put("/:id", requireProjectOwner, async (req, res) => {
  try {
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
    } = req.body;

    const updateSet = {
      name: name ? name.trim() : undefined,
      description: description !== undefined ? description : undefined,
      base_url: base_url ? base_url.trim().replace(/\/+$/, "") : undefined,
      health_path: health_path !== undefined ? health_path : undefined,
      auth_type: auth_type || undefined,
      auth_config: auth_config !== undefined ? auth_config : undefined,
      integration_mode: integration_mode || undefined,
      allowed_domains: allowed_domains || undefined,
      enable_mutating_actions: false,
      require_action_confirmation: require_action_confirmation !== undefined ? require_action_confirmation : undefined,
      llm_config: llm_config !== undefined ? {provider: llm_config?.provider === "none" ? "none" : "local"} : undefined,
      updated_at: new Date(),
    };

    if (db_access_enabled !== undefined) {
      updateSet.db_access_enabled = Boolean(db_access_enabled);
      if (db_access_enabled && db_config) {
        const rawUri = db_config.db_uri || db_config.uri;
        if (!rawUri || !["mongodb","postgresql","mysql","mssql","sqlite","supabase"].includes(db_config.db_type || "mongodb")) return res.status(400).json({detail:"Valid supported database type and connection required"});
        updateSet.db_config = {
          db_type: db_config.db_type || "mongodb",
          encrypted_uri: rawUri ? encrypt(rawUri) : undefined,
          masked_uri: rawUri ? maskDatabaseUri(rawUri) : undefined,
          db_name: db_config.db_name || undefined,
          updated_at: new Date(),
        };
      } else if (!db_access_enabled) {
        updateSet.db_config = null;
      }
    }

    const project = await Project.findOneAndUpdate(
      { id: Number(req.params.id) },
      { $set: updateSet },
      { new: true }
    );

    if (!project) {
      return res.status(404).json({ detail: "Project not found" });
    }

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
      { id: Number(req.params.id), ...ownerFilter(req.user), approval_status: {$ne:"pending"} },
      { $set: { is_active: !!is_active, updated_at: new Date() } },
      { new: true }
    );

    if (!project) {
      return res.status(409).json({ detail: "Project approval is required before changing its status." });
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
    const email = req.body?.email;
    if (!Number.isSafeInteger(id) || id < 1 || typeof email !== "string" || !email.trim()) return res.status(400).json({detail:"Project ID and user email required"});
    if (!await Project.exists({id,is_active:true})) return res.status(404).json({detail:"Active project not found"});
    const user = await User.findOneAndUpdate({email:email.trim().toLowerCase(),role:{$in:["admin","client","user"]},is_active:true},{$set:{project_id:id}},{new:true}).select("id username email project_id -_id");
    if (!user) return res.status(404).json({detail:"Active client account not found"});
    return res.json(user);
  } catch (err) { return res.status(500).json({detail:"Could not assign user"}); }
});

// DELETE /api/projects/:id
router.delete("/:id", authenticateToken, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isSafeInteger(projectId) || projectId < 1) return res.status(400).json({detail:"Invalid project ID"});

    const isSuperAdmin = req.user.role === "super_admin";
    const canOwnProjects = ["admin", "client", "user"].includes(req.user.role) && Number(req.user.user_id) > 0;
    if (!isSuperAdmin && !canOwnProjects) return res.status(403).json({detail:"Workspace account required"});

    const filter = isSuperAdmin ? {id:projectId} : {id:projectId, ...ownerFilter(req.user)};
    const project = await Project.findOneAndUpdate(filter, { $set: { is_active: false } });
    if (!project) {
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
    await User.updateMany({project_id:projectId}, {$set:{project_id:null}});
    await Project.deleteOne({id:projectId});

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
});

// POST /api/projects/:id/test-connection
router.post("/:id/test-connection", requireProjectOwner, async (req, res) => {
  try {
    if (!await Project.exists({id:Number(req.params.id),approval_status:{$ne:"pending"}})) {
      return res.status(403).json({detail:"Super Admin approval required."});
    }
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
      role: "user",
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
