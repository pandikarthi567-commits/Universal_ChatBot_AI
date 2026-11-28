'use strict';

const axios = require('axios');
const Endpoint = require('../models/Endpoint');
const { scalar } = require('./database');
const { tokens } = require('./planner');

function approvedUrl(project, path) {
  const base = new URL(project.base_url);
  const url = new URL(path, base);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== base.origin || url.username || url.password || url.hash) {
    throw new Error('Unapproved URL');
  }
  return url;
}

async function get(project, path, headers = {}) {
  const url = approvedUrl(project, path);
  const response = await axios.get(url.href, {
    headers, timeout: 7000, maxRedirects: 0, proxy: false, maxContentLength: 1024 * 1024,
  });
  return response.data;
}

async function runApi(project, { resource, operation, where }) {
  if (operation === 'count') throw new Error('List endpoints do not provide authoritative totals');
  if (where) throw new Error('API filtering is not supported');
  const endpoint = await Endpoint.findOne({
    id: resource.endpoint_id, project_id: project.id, is_active: true,
    is_approved: true, http_method: 'GET', is_mutating: false,
  });
  if (!endpoint || /[{}]/.test(endpoint.path) || endpoint.expected_params?.length || endpoint.auth_roles?.length) {
    throw new Error('Endpoint not approved for generic access');
  }

  const headers = {};
  if (project.metadata?.universal?.use_upstream_auth === true) {
    if (project.auth_config?.token) headers.Authorization = 'Bearer ' + project.auth_config.token;
    if (project.auth_config?.api_key) headers[project.auth_config.header_name || 'X-API-Key'] = project.auth_config.api_key;
  }
  let data = await get(project, endpoint.path, headers);
  if (endpoint.response_root_key) data = data?.[endpoint.response_root_key];
  if (typeof data === 'string') data = [{ text: data }];
  else if (data && typeof data === 'object' && !Array.isArray(data)) data = [data];
  if (!Array.isArray(data)) throw new Error('Endpoint must return text, an object, or an array');

  const rows = data.slice(0, 20).map(row => typeof row === 'string' ? { text: row } : row)
    .map(row => Object.fromEntries(resource.fields.filter(field => row && Object.hasOwn(row, field))
      .map(field => [field, scalar(row[field])])))
    .filter(row => Object.keys(row).length);
  return { rows, limit: 20 };
}

async function websiteEvidence(project, question) {
  const paths = project.metadata?.universal?.website_paths;
  const questionTokens = tokens(question);
  if (!Array.isArray(paths) || !questionTokens.size) return [];
  const results = [];
  for (const path of paths.slice(0, 5)) {
    try {
      const response = await get(project, path);
      if (typeof response !== 'string') continue;
      const plain = response.replace(/<(script|style|noscript|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<!--[^]*?-->/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      for (let offset = 0; offset < Math.min(plain.length, 40000); offset += 700) {
        const content = plain.slice(offset, offset + 900);
        const pageTokens = tokens(content);
        const score = [...questionTokens].filter(token => pageTokens.has(token)).length / questionTokens.size;
        if (score >= 0.5) results.push({ content, source: approvedUrl(project, path).href, score });
      }
    } catch {
      // One unavailable page does not block other project sources.
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 3);
}

module.exports = { runApi, websiteEvidence, approvedUrl };
