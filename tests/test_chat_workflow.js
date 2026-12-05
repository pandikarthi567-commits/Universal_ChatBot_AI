const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('../backend/node_modules/sqlite3');
const axios = require('../backend/node_modules/axios');
const mongoose = require('../backend/node_modules/mongoose');
const Endpoint = require('../backend/models/Endpoint');
const Project = require('../backend/models/Project');
const Conversation = require('../backend/models/Conversation');
const ProjectKnowledge = require('../backend/models/ProjectKnowledge');
const nlpService = require('../backend/services/nlpService');
const ai = require('../backend/services/aiProviderManager');

test('diagnostics distinguish NLP authentication failure and check both OpenAI models', async context => {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'diagnostic-test-key';
  context.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  });
  context.mock.method(axios, 'get', async url => {
    if (url.endsWith('/health')) return { data: { status: 'ok', nltk_version: '3.10.4' } };
    return { status: url.endsWith('/' + encodeURIComponent(process.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-2.5-flare')) ? 403 : 200 };
  });
  const post = context.mock.method(axios, 'post', async () => {
    throw Object.assign(new Error('Unauthorized'), { response: { status: 401 } });
  });
  assert.deepEqual(await nlpService.getNlpHealth(), { reachable: true, ready: false, nltk: '3.10.4', issue: 'authentication' });
  post.mock.mockImplementation(async () => ({ data: { tokens: ['products'] } }));
  assert.equal((await nlpService.getNlpHealth()).ready, true);
  const { providers: { openai } } = await ai.getProviderHealth();
  assert.equal(openai.ready, true);
  assert.equal(openai.image_ready, false);
  assert.equal(openai.image_status, 403);
});

test('NLP posts questions to loopback without a proxy or redirects', async context => {
  const post = axios.post;
  context.after(() => { axios.post = post; });
  axios.post = async (url, body, options) => {
    assert.equal(url, 'http://127.0.0.1:8001/api/nlp/process');
    assert.equal(body.question, 'Example question');
    assert.equal(options.proxy, false);
    assert.equal(options.maxRedirects, 0);
    return { data: { detected_intent: 'Unknown' } };
  };
  const result = await nlpService.processQuestionWithNLP({ question: 'Example question' });
  assert.equal(result.detected_intent, 'Unknown');
});

test('OpenAI generation sends text and image requests using the server key', async context => {
  const post = axios.post;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-openai-key';
  context.after(() => {
    axios.post = post;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  });
  axios.post = async (url, body, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-openai-key');
    assert.equal(options.maxRedirects, 0);
    if (url === 'https://api.openai.com/v1/images/generations') {
      assert.equal(body.prompt, 'Create a project logo');
      assert.equal(body.output_format, 'png');
      return { data: { data: [{ b64_json: 'fixture-image' }] } };
    }
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.deepEqual(body.input, [{ role: 'user', content: 'What is a database?' }]);
    assert.equal(body.store, false);
    return { data: { model: 'fixture', output: [{ type: 'message', role: 'assistant',
      content: [{ type: 'output_text', text: 'A database stores organized data.' }] }] } };
  };
  const result = await ai.generate([{ role: 'user', content: 'What is a database?' }]);
  assert.equal(result.provider, 'openai');
  assert.equal(result.text, 'A database stores organized data.');
  const image = await ai.generateImage('Create a project logo');
  assert.deepEqual(image.image, { media_type: 'image/png', base64: 'fixture-image' });
});

test('chat API uses approved sources and ignores legacy inline answer text', async context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-workflow-'));
  const file = path.join(dir, 'catalog.sqlite');
  const db = new sqlite3.Database(file);
  await new Promise((resolve, reject) => db.exec(
    "CREATE TABLE products (name TEXT, qty INT, price INT, internal_note TEXT); INSERT INTO products VALUES ('Product A', 2, 25, 'private'), ('Product C', 0, 50, 'private');",
    error => error ? reject(error) : resolve()
  ));
  await new Promise(resolve => db.close(resolve));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const original = [nlpService.processQuestionWithNLP, ai.generate, ai.generateImage, Endpoint.findOne, axios.get, Project.findOne, Project.find];
  context.after(() => {
    [nlpService.processQuestionWithNLP, ai.generate, ai.generateImage, Endpoint.findOne, axios.get, Project.findOne, Project.find] = original;
  });
  Project.find = () => ({ select: () => ({ lean: async () => [] }) });

  nlpService.processQuestionWithNLP = async ({ question }) => ({
    detected_intent: question.includes('account recovery') ? 'reset_help' : null, confidence: 0.95, language_hint: 'en',
  });
  let sentEvidence;
  let modelCalls = 0;
  ai.generate = async (messages, options) => {
    modelCalls++;
    const input = messages.at(-1).content;
    if (options.json) {
      const { question, resources } = JSON.parse(input);
      assert.deepEqual(resources.map(item => item.name), ['shipping', 'reset_help']);
      const resource = question.includes('credentials') ? 'reset_help' : 'unapproved_resource';
      return { text: JSON.stringify({ resource }), provider: 'openai' };
    }
    sentEvidence = input.startsWith('{') ? JSON.parse(input).evidence : undefined;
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

  ai.generateImage = async prompt => {
    assert.equal(prompt, 'Create a catalog banner');
    return { provider: 'openai', model: 'fixture-image-model', image: { media_type: 'image/png', base64: 'fixture' } };
  };
  const { ask } = require('../backend/universal/routes');
  async function request(project, question, mode) {
    Project.findOne = async query => {
      assert.equal(query.project_code, project.project_code);
      return project;
    };
    const request = { params: { projectCode: project.project_code }, user: { project_id: project.id, user_id: 1 },
      body: { question, mode, session_id: 'test' } };
    let body;
    await ask(request, { json(value) { body = value; }, status(code) { assert.fail('Unexpected status ' + code); } });
    return body;
  }

  const products = { source: 'database', name: 'products', table: 'products',
    fields: ['name', 'qty', 'price'], filters: ['name', 'qty', 'price'], field_types: { qty: 'number', price: 'number' } };
  const project = { id: 4, project_code: 'CATALOG', base_url: 'https://project.example',
    db_access_enabled: true, db_config: { db_type: 'sqlite', uri: file },
    metadata: { universal: { resources: [products] } } };
  const image = await request(project, 'Create a catalog banner', 'image');
  assert.equal(image.response_type, 'IMAGE');
  assert.equal(image.project_id, project.id);
  assert.deepEqual(image.image, { media_type: 'image/png', base64: 'fixture' });
  assert.equal(modelCalls, 0);

  let result = await request(project, 'How many products?');
  assert.equal(result.source, 'database');
  assert.equal(result.answer, 'Fixture answer');
  assert.deepEqual(sentEvidence, [{ total: 2 }]);
  result = await request(project, 'Product A stock irukka?');
  assert.deepEqual(result.data, [{ name: 'Product A', qty: 2, price: 25 }]);
  assert.deepEqual(sentEvidence, [{ name: 'Product A', qty: 2, price: 25 }]);
  result = await request(project, 'What is the price of Product A?');
  assert.equal(result.answer, 'Fixture answer');
  assert.equal(modelCalls, 3);
  result = await request(project, 'How many products are in stock?');
  assert.deepEqual(sentEvidence, [{ total: 1 }]);
  assert.equal(modelCalls, 4);
  result = await request(project, 'How many active products?');
  assert.equal(result.metadata.databaseQueried, false);
  assert.match(result.answer, /specify/);
  project.metadata.universal.answer_text = 'Product B is in stock.';
  sentEvidence = undefined;
  result = await request(project, 'Show product B in stock');
  assert.equal(result.source, 'database_empty');
  assert.match(result.answer, /no matching database records/i);
  assert.equal(sentEvidence, undefined);

  project.db_access_enabled = false;
  project.metadata.universal.resources = [products,
    { source: 'api', name: 'shipping', endpoint_id: 1, fields: ['text'] },
    { source: 'api', name: 'reset_help', endpoint_id: 2, fields: ['text'] },
  ];
  result = await request(project, 'How does account recovery work?');
  assert.equal(result.source, 'application_api');
  assert.equal(result.metadata.databaseQueried, false);
  assert.equal(sentEvidence[0].text, 'Use Forgot Password from the sign-in page.');

  result = await request(project, 'Show how I regain access to this application after losing my credentials');
  assert.equal(result.metadata.agentSelectedResource, 'reset_help');
  assert.equal(result.source, 'application_api');
  assert.equal(sentEvidence[0].text, 'Use Forgot Password from the sign-in page.');

  project.metadata.universal.answer_text = 'The support desk opens at 9 AM.';
  sentEvidence = undefined;
  result = await request(project, 'Show this project support desk hours');
  assert.equal(result.source, 'none');
  assert.equal(sentEvidence, undefined);
  result = await request(project, 'How many planets are in the Solar System?');
  assert.equal(result.source, 'general_ai');
  assert.equal(result.answer, 'Fixture answer');
  assert.equal(sentEvidence, undefined);

  const previousConversationFind = Conversation.findOne;
  const previousKnowledgeFind = ProjectKnowledge.find;
  const previousReadyState = mongoose.connection.readyState;
  context.after(() => {
    Conversation.findOne = previousConversationFind;
    ProjectKnowledge.find = previousKnowledgeFind;
    mongoose.connection.readyState = previousReadyState;
  });
  Project.find = filter => {
    assert.deepEqual(filter, { id: { $ne: project.id } });
    return { select: () => ({ lean: async () => [{ name: 'Payroll Hub', project_code: 'PAYROLL' }] }) };
  };
  Conversation.findOne = () => assert.fail('Cross-project questions must stop before conversation lookup');
  mongoose.connection.readyState = 1;
  const callsBeforeMismatch = modelCalls;
  result = await request(project, 'Show payroll hub records');
  assert.equal(result.response_type, 'PROJECT_MISMATCH');
  assert.equal(modelCalls, callsBeforeMismatch);

  Conversation.findOne = async () => null;
  ProjectKnowledge.find = async filter => {
    assert.deepEqual(filter, { project_id: project.id, is_active: true });
    return [{ title: 'Support desk hours', content: 'The support desk opens at 9 AM.', source: 'handbook' }];
  };
  result = await request(project, 'When does the support desk open?');
  assert.equal(result.source, 'project_context');
  assert.deepEqual(result.sources, ['Support desk hours']);
  assert.equal(sentEvidence[0].content, 'The support desk opens at 9 AM.');
});
