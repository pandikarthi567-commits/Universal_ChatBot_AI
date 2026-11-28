const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('../backend/node_modules/sqlite3');
const axios = require('../backend/node_modules/axios');
const Endpoint = require('../backend/models/Endpoint');
const Project = require('../backend/models/Project');
const nlpService = require('../backend/services/nlpService');
const ai = require('../backend/services/aiProviderManager');

test('chat API routes database, upstream API, and registered text through the approved sources', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-workflow-'));
  const file = path.join(dir, 'catalog.sqlite');
  const db = new sqlite3.Database(file);
  await new Promise((resolve, reject) => db.exec(
    "CREATE TABLE products (name TEXT, qty INT, internal_note TEXT); INSERT INTO products VALUES ('Product A', 2, 'private');",
    error => error ? reject(error) : resolve()
  ));
  await new Promise(resolve => db.close(resolve));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const original = [nlpService.processQuestionWithNLP, ai.generate, Endpoint.findOne, axios.get, Project.findOne];
  context.after(() => {
    [nlpService.processQuestionWithNLP, ai.generate, Endpoint.findOne, axios.get, Project.findOne] = original;
  });

  nlpService.processQuestionWithNLP = async ({ question }) => ({
    detected_intent: question.includes('account recovery') ? 'reset_help' : null, confidence: 0.95, language_hint: 'en',
  });
  let sentEvidence;
  ai.generate = async messages => {
    sentEvidence = JSON.parse(messages.at(-1).content).evidence;
    return { text: 'Fixture answer', provider: 'fixture', model: 'fixture' };
  };
  Endpoint.findOne = async query => {
    assert.equal(query.id, 2);
    assert.equal(query.project_id, 4);
    assert.equal(query.http_method, 'GET');
    assert.equal(query.is_approved, true);
    return { path: '/reset' };
  };
  axios.get = async url => {
    assert.equal(url, 'https://project.example/reset');
    return { data: 'Use Forgot Password from the sign-in page.' };
  };

  const { ask } = require('../backend/universal/routes');
  async function request(project, question) {
    Project.findOne = async query => {
      assert.equal(query.project_code, project.project_code);
      return project;
    };
    const request = { params: { projectCode: project.project_code }, user: { project_id: project.id, user_id: 1 },
      body: { question, session_id: 'test' } };
    let body;
    await ask(request, { json(value) { body = value; }, status(code) { assert.fail('Unexpected status ' + code); } });
    return body;
  }

  const products = { source: 'database', name: 'products', table: 'products',
    fields: ['name', 'qty'], filters: ['name', 'qty'], field_types: { qty: 'number' } };
  const project = { id: 4, project_code: 'CATALOG', base_url: 'https://project.example',
    db_access_enabled: true, db_config: { db_type: 'sqlite', uri: file },
    metadata: { universal: { resources: [products] } } };
  let result = await request(project, 'How many products?');
  assert.equal(result.source, 'database');
  assert.deepEqual(sentEvidence, [{ total: 1 }]);
  result = await request(project, 'Product A stock irukka?');
  assert.deepEqual(result.data, [{ name: 'Product A', qty: 2 }]);
  assert.deepEqual(sentEvidence, result.data);
  result = await request(project, 'Show product B in stock');
  assert.equal(result.source, 'database_empty');

  project.db_access_enabled = false;
  project.metadata.universal.resources = [products,
    { source: 'api', name: 'shipping', endpoint_id: 1, fields: ['text'] },
    { source: 'api', name: 'reset_help', endpoint_id: 2, fields: ['text'] },
  ];
  result = await request(project, 'How does account recovery work?');
  assert.equal(result.source, 'application_api');
  assert.equal(result.metadata.databaseQueried, false);
  assert.equal(sentEvidence[0].text, 'Use Forgot Password from the sign-in page.');

  project.metadata.universal.answer_text = 'The support desk opens at 9 AM.';
  result = await request(project, 'When does the support desk open?');
  assert.equal(result.source, 'project_context');
  assert.equal(result.answer, 'Fixture answer');
  result = await request(project, 'xyzzy');
  assert.equal(result.source, 'none');
  assert.match(result.answer, /could not find matching/i);
});
