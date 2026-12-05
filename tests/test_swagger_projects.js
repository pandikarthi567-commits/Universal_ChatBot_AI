const assert = require('node:assert/strict');
const { test } = require('node:test');
const mongoose = require('../backend/node_modules/mongoose');
const Project = require('../backend/models/Project');
const { getDynamicSwaggerSpec, swaggerOptions, swaggerUi } = require('../backend/config/swagger');
const { router } = require('../backend/universal/routes');

test('Swagger lists only active projects and removes deleted projects on the next request', async t => {
  const previousState = mongoose.connection.readyState;
  mongoose.connection.readyState = 1;
  t.after(() => { mongoose.connection.readyState = previousState; });
  let records = [{ name: 'Catalog', project_code: 'CATALOG' }];
  t.mock.method(Project, 'find', (filter, projection) => {
    assert.equal(filter.is_active, true);
    assert.deepEqual(filter.approval_status, { $in: [null, "approved"] });
    assert.deepEqual(projection, { name: 1, project_code: 1, _id: 0 });
    return { sort: () => ({ lean: async () => records.filter(item => !filter.project_code || item.project_code === filter.project_code) }) };
  });

  const spec = await getDynamicSwaggerSpec();
  assert.equal(Object.keys(spec.paths)[0], '/health');
  assert.deepEqual(Object.keys(spec.paths).slice(-2), ['/api/projects/register', '/api/chat/CATALOG']);
  assert.deepEqual(spec.tags.map(tag => tag.name), [
    'Health', 'Authentication',
    'Project Analyzer & Auto-Discovery', 'Project Knowledge Base', 'Project Endpoints & Approval', 'Chat & NLP Execution',
    'Create Project or Application', 'All Project APIs',
  ]);
  assert.deepEqual(spec.paths['/api/chat/CATALOG'].get.tags, ['All Project APIs']);
  assert.equal(spec.paths['/api/chat/CATALOG'].get['x-project-label'], 'Catalog (CATALOG)');
  assert.equal(spec.paths['/api/chat/CATALOG'].post['x-project-label'], undefined);
  assert.equal(spec.paths['/api/chat/CATALOG'].get.operationId, 'verifyProjectKey_CATALOG');
  assert.equal(spec.paths['/api/chat/CATALOG'].post.operationId, 'testProjectChat_CATALOG');
  assert.equal(spec.paths['/api/chat/CATALOG'].get.responses[200].content['application/json'].example.project_code, 'CATALOG');
  assert.deepEqual(spec.paths['/health'].get.security, []);
  assert.deepEqual(spec.paths['/api/projects/{id}/knowledge'].post.security, [{ WorkspaceBearer: [] }]);
  assert.ok(!Object.keys(spec.paths).some(path => /resume|\/complete$|\/confirm$/.test(path)));
  assert.deepEqual(spec.paths['/api/projects/register'].post.security, [{ WorkspaceBearer: [] }]);
  assert.deepEqual(Object.keys((await getDynamicSwaggerSpec('catalog')).paths), ['/api/chat/CATALOG']);
  assert.deepEqual(Object.keys(spec.paths['/api/chat/CATALOG']), ['get', 'post']);
  assert.deepEqual(spec.security, [{ ProjectKey: [] }]);
  assert.equal(spec.components.securitySchemes.ProjectKey.name, 'X-API-Key');
  assert.match(swaggerUi.generateHTML(null, swaggerOptions), /\/docs\/theme\.css/);

  records = [];
  const empty = await getDynamicSwaggerSpec();
  assert.equal(Object.keys(empty.paths).at(-1), '/api/projects/register');
  assert.ok(!empty.tags.some(tag => tag.name === 'All Project APIs'));
  assert.ok(!empty.paths['/api/chat/CATALOG']);
  assert.equal(await getDynamicSwaggerSpec('catalog'), null);
});

test('project API key verification requires a matching active project key', async t => {
  const route = router.stack.find(layer => layer.route?.path === '/chat/:projectCode' && layer.route.methods.get).route;
  const authenticate = route.stack[0].handle;
  let active = true;
  t.mock.method(Project, 'findOne', async filter => {
    assert.equal(filter.is_active, true);
    assert.deepEqual(filter.approval_status, { $in: [null, "approved"] });
    const key = filter.$or[0]['auth_config.api_key'];
    return active && filter.project_code === 'CATALOG' && key === 'fixture-key'
      ? { id: 4, name: 'Catalog', project_code: 'CATALOG' } : null;
  });

  async function check(projectCode, key, status) {
    const req = { params: { projectCode }, get: name => name === 'X-API-Key' ? key : undefined };
    const res = {
      status(code) { assert.equal(code, status); return this; },
      json(body) { assert.equal(typeof body.detail, 'string'); },
    };
    let accepted = false;
    await authenticate(req, res, error => {
      assert.ifError(error);
      accepted = true;
    });
    assert.equal(accepted, status === 200);
    if (accepted) assert.equal(req.verifiedProject.project_code, 'CATALOG');
  }

  await check('catalog', undefined, 401);
  await check('other', 'fixture-key', 401);
  await check('catalog', 'fixture-key', 200);
  active = false;
  await check('catalog', 'fixture-key', 401);
});
