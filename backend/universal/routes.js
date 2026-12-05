'use strict';

const express = require('express');
const Project = require('../models/Project');
const Endpoint = require('../models/Endpoint');
const { authenticateToken, requireAdmin, requireProjectOwner, canChat } = require('../middleware/auth');
const { answerQuestion } = require('./engine');
const { usableProjects } = require('../services/projectAccess');
const { validateResources } = require('./planner');
const { approvedUrl } = require('./sources');
const { getProviderHealth } = require('../services/aiProviderManager');

const router = express.Router();
const rate = new Map();

function throttle(req, res, next) {
  const key = String(req.user.user_id) + ':' + String(req.user.project_id || 'admin');
  const now = Date.now();
  if (rate.size > 10000) {
    for (const [k, v] of rate) {
      if (v.until < now) rate.delete(k);
    }
  }
  const current = rate.get(key) || { until: 0, n: 0 };
  if (current.until <= now) {
    current.until = now + 60000;
    current.n = 0;
  }
  if (++current.n > 60) {
    return res.status(429).json({ detail: 'Rate limit exceeded. Please wait before sending more requests.' });
  }
  rate.set(key, current);
  next();
}

async function ask(req, res) {
  try {
    const b = req.body || {};
    let code = req.params.projectCode || b.project_code;
    if (code && typeof code !== 'string') return res.status(400).json({ detail: 'Invalid project code' });
    if (b.project_code != null && (typeof b.project_code !== 'string' ||
        b.project_code.toUpperCase() !== code?.toUpperCase())) {
      return res.status(400).json({ detail: 'Project mismatch' });
    }

    const id = Number(b.project_id || req.user.project_id);
    const filter = code ? { project_code: code.toUpperCase() } : { id };
    if (!code && !Number.isSafeInteger(id)) return res.status(400).json({ detail: 'Explicit project required' });

    const project = await Project.findOne({ ...filter, ...usableProjects });
    if (!project) return res.status(404).json({ detail: 'Active project not found' });

    if (!canChat(req.user,project)) {
      return res.status(403).json({ detail: 'Project access denied' });
    }
    if (b.project_id && Number(b.project_id) !== project.id) {
      return res.status(400).json({ detail: 'Project mismatch' });
    }

    if (
      typeof b.session_id !== 'string' ||
      !b.session_id.trim() ||
      b.session_id.length > 128 ||
      typeof b.question !== 'string' ||
      !b.question.trim() ||
      b.question.length > 2000
    ) {
      return res.status(400).json({ detail: 'session_id (1-128 chars) and question (1-2000 chars) are required' });
    }

    const mode = b.mode ?? 'text';
    if (mode !== 'text' && mode !== 'image') return res.status(400).json({ detail: 'Invalid chat mode' });
    const answer = await answerQuestion(project, req.user, b.session_id.trim(), b.question.trim(), { mode });
    res.json(answer);
  } catch (err) {
    console.error('Universal query failed:', err);
    res.status(500).json({
      success: false,
      response_type: 'ERROR',
      answer: 'Unable to process the question.',
      detail: 'Internal server error',
    });
  }
}

/**
 * Server-Sent Events (SSE) streaming chat endpoint
 */
async function streamAsk(req, res) {
  const b = req.method === 'GET' ? req.query : req.body || {};
  const code = req.params.projectCode || b.project_code;
  if (b.project_code != null && (typeof b.project_code !== 'string' ||
      b.project_code.toUpperCase() !== code.toUpperCase())) {
    return res.status(400).json({ detail: 'Project mismatch' });
  }
  const id = Number(b.project_id || req.user.project_id);
  const filter = code ? { project_code: String(code).toUpperCase() } : { id };

  const project = await Project.findOne({ ...filter, ...usableProjects });
  if (!project) {
    return res.status(404).json({ detail: 'Active project not found' });
  }

  if (!canChat(req.user,project)) {
    return res.status(403).json({ detail: 'Project access denied' });
  }
  if (b.project_id != null && Number(b.project_id) !== project.id) {
    return res.status(400).json({ detail: 'Project mismatch' });
  }

  const sessionId = String(b.session_id || '').trim();
  const question = String(b.question || '').trim();
  if (!sessionId || sessionId.length > 128 || !question || question.length > 2000) {
    return res.status(400).json({ detail: 'session_id and question required' });
  }

  const mode = b.mode ?? 'text';
  if (mode !== 'text' && mode !== 'image') return res.status(400).json({ detail: 'Invalid chat mode' });

  // Set headers for SSE streaming
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const controller = new AbortController();
  function send(event) {
    if (!res.destroyed) res.write('data: ' + JSON.stringify(event) + '\n\n');
  }
  res.once('close', () => controller.abort());
  const heartbeat = setInterval(() => {
    if (!res.destroyed) res.write(': keepalive\n\n');
  }, 15000);
  try {
    send({ status: 'thinking' });
    const result = await answerQuestion(project, req.user, sessionId, question, {
      signal: controller.signal, mode,
      onToken: token => send({ token }),
    });
    send({ done: true, result });
  } catch {
    send({ error: 'Chat streaming failed.' });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}

async function authenticateProjectKey(req, res, next) {
  const key = req.get('X-API-Key') || req.get('API-Key');
  if (!key) return res.status(401).json({ detail: 'Provide the project API key in X-API-Key' });
  try {
    const project = await Project.findOne({
      project_code: req.params.projectCode.toUpperCase(),
      ...usableProjects,
      $or: [{ 'auth_config.api_key': key }, { 'auth_config.apiKey': key }],
    }, { id: 1, name: 1, project_code: 1 });
    if (!project) return res.status(401).json({ detail: 'Invalid API key or inactive project' });
    req.user = { user_id: -Number(project.id), role: 'user', project_id: project.id };
    req.verifiedProject = project;
    return next();
  } catch (error) {
    return next(error);
  }
}

router.get('/chat/:projectCode', authenticateProjectKey, throttle, (req, res) => {
  res.set('Cache-Control', 'no-store').json({
    success: true,
    project_code: req.verifiedProject.project_code,
    project_name: req.verifiedProject.name,
  });
});
router.post('/chat/:projectCode', (req, res, next) => {
  const authenticate = req.get('X-API-Key') || req.get('API-Key') ? authenticateProjectKey : authenticateToken;
  return authenticate(req, res, next);
}, throttle, ask);
const handleStream = (req, res, next) => streamAsk(req, res).catch(next);
router.post('/chat/:projectCode/stream', authenticateToken, throttle, handleStream);
router.get('/chat/:projectCode/stream', authenticateToken, throttle, handleStream);

// Health check for AI provider status and active models
router.get('/ai/health', requireAdmin, async (req, res) => {
  try {
    const health = await getProviderHealth();
    res.json(health);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin-only setup. No arbitrary user-supplied endpoints, fields, or SQL at chat time.
router.put('/projects/:id/universal', requireProjectOwner, async (req, res) => {
  try {
    const project = await Project.findOne({ id: Number(req.params.id) });
    if (!project) return res.status(404).json({ detail: 'Project not found' });

    const resources = validateResources(req.body.resources || []);
    const website_paths = req.body.website_paths || [];
    if (!Array.isArray(website_paths) || website_paths.length > 5 || website_paths.some((p) => typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//'))) {
      throw new Error('Provide up to 5 same-origin website paths starting with /');
    }

    website_paths.forEach((p) => approvedUrl(project, p));

    for (const r of resources.filter((r) => r.source === 'api')) {
      const ep = await Endpoint.findOne({
        id: r.endpoint_id,
        project_id: project.id,
        is_active: true,
        is_approved: true,
        http_method: 'GET',
        is_mutating: false,
      });
      if (!ep) throw new Error('API endpoint is not approved for this project');
      approvedUrl(project, ep.path);
    }

    project.set('metadata.universal', {
      ...project.metadata?.universal,
      resources,
      website_paths,
      use_upstream_auth: req.body.use_upstream_auth ?? project.metadata?.universal?.use_upstream_auth ?? false,
    });
    project.markModified('metadata');
    await project.save();

    res.json({
      project_code: project.project_code,
      chat_endpoint: '/api/chat/' + project.project_code.toLowerCase(),
      resources,
      website_paths,
    });
  } catch (e) {
    res.status(400).json({ detail: e.message });
  }
});

module.exports = { router, ask, throttle, streamAsk };
