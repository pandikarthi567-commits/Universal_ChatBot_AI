const assert = require("node:assert/strict");
const { test } = require("node:test");
process.env.JWT_SECRET = "application-approval-test-secret-only";

const jwt = require("../backend/node_modules/jsonwebtoken");
const Project = require("../backend/models/Project");
const User = require("../backend/models/User");
const projectsRouter = require("../backend/routes/projects");
const { ask } = require("../backend/universal/routes");

function request(method, path, userId, { params = {}, body = {} } = {}) {
  const route = projectsRouter.stack.find(layer => layer.route?.path === path && layer.route.methods[method]).route;
  const token = jwt.sign({ user_id: userId, token_type: "access" }, process.env.JWT_SECRET);
  return new Promise((resolve, reject) => {
    const req = { params, body, headers: { authorization: `Bearer ${token}` } };
    const res = {
      statusCode: 200,
      status(status) { this.statusCode = status; return this; },
      set() { return this; },
      json(data) { resolve({ status: this.statusCode, data }); },
      end() { resolve({ status: this.statusCode }); },
    };
    let index = 0;
    function next(error) {
      if (error) return reject(error);
      return Promise.resolve(route.stack[index++].handle(req, res, next)).catch(reject);
    }
    next();
  });
}

test("application review details expose configuration summaries without connection credentials", async context => {
  const project = {
    id: 12, name: "Catalog", project_code: "CATALOG", owner_user_id: 2, reviewed_by: 1,
    is_active: true, approval_status: "rejected", review_note: "Check the data source.",
    description: "Inventory project", integration_mode: "MODE_B_DIRECT_API", analysis_status: "completed",
    db_access_enabled: true,
    db_config: { db_type: "postgresql", db_name: "inventory", encrypted_uri: "private-db-connection" },
    auth_config: { api_key: "private-api-key" },
    metadata: { universal: { resources: [{ source: "database", table: "internal" }, { source: "api" }] } },
  };
  const users = [
    { id: 1, role: "super_admin", username: "reviewer" },
    { id: 2, role: "client", username: "owner" },
    { id: 3, role: "client", username: "recipient", project_id: 12 },
    { id: 4, role: "client", username: "unrelated" },
  ];
  context.mock.method(User, "findOne", ({ id }) => ({ select: () => users.find(user => user.id === id) }));
  context.mock.method(User, "find", ({ id }) => ({ select: () => ({ lean: async () => users.filter(user => id.$in.includes(user.id)) }) }));
  context.mock.method(Project, "find", filter => ({
    select: fields => {
      assert.ok(fields.includes("db_config.db_type"));
      assert.ok(!fields.includes("encrypted_uri") && !fields.includes("auth_config"));
      const visible = !filter || filter.$or.some(scope => scope.id === project.id || scope.owner_user_id === project.owner_user_id);
      return { sort: () => ({ lean: async () => visible ? [project] : [] }) };
    },
  }));

  const { data: [owned] } = await request("get", "/application-status", 2);
  const { data: [assigned] } = await request("get", "/application-status", 3);
  const { data: [admin] } = await request("get", "/approvals", 1);
  assert.deepEqual(owned.database, { enabled: true, type: "postgresql", name: "inventory", resources: 1 });
  assert.equal(assigned.database.name, null);
  assert.equal(assigned.approval_status, "rejected");
  assert.equal(assigned.review_note, "Check the data source.");
  assert.equal(admin.reviewer_name, "reviewer");
  assert.equal(admin.api_resources, 1);
  assert.deepEqual((await request("get", "/application-status", 4)).data, []);
  assert.equal((await request("get", "/approvals", 3)).status, 403);
  assert.doesNotMatch(JSON.stringify([owned, assigned, admin]), /private-db-connection|private-api-key|"table":/);
});

test("a pending application requires Super Admin approval before chat or assignment", async context => {
  const project = { id: 12, name: "Catalog", project_code: "CATALOG", owner_user_id: 2, is_active: true, approval_status: "pending" };
  const accounts = [
    { id: 1, role: "super_admin", username: "reviewer" },
    { id: 2, role: "client", username: "creator" },
    { id: 3, role: "client", username: "recipient", project_id: null },
  ];
  const id = { id: "12" };
  const select = value => ({ select: () => value });
  function usable(filter) {
    return filter.is_active === project.is_active && filter.approval_status.$in.includes(project.approval_status);
  }

  context.mock.method(User, "findOne", ({ id: userId }) => select(accounts.find(user => user.id === userId)));
  context.mock.method(Project, "exists", async filter => filter.id === project.id && usable(filter));
  context.mock.method(Project, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter.id, project.id);
    Object.assign(project, update.$set);
    return select({ ...project });
  });
  context.mock.method(User, "findOneAndUpdate", (filter, update) => {
    const user = accounts.find(account => account.id === filter.id && filter.role.$in.includes(account.role));
    if (user) Object.assign(user, update.$set);
    return select(user);
  });
  context.mock.method(User, "updateOne", async (filter, update) => {
    const user = accounts.find(account => account.id === filter.id && account.project_id === filter.project_id);
    if (user) Object.assign(user, update.$set);
  });
  context.mock.method(Project, "find", filter => ({
    select: () => ({
      sort: () => filter.$or.some(scope => scope.id === project.id || scope.owner_user_id === project.owner_user_id)
        && usable(filter) ? [{ ...project }] : [],
    }),
  }));

  const review = (actor, status) => request("patch", "/:id/approval", actor, { params: id, body: { status } });
  const assign = actor => request("post", "/:id/assign-user", actor, { params: id, body: { user_id: 3 } });
  const chatOptions = actor => request("get", "/chat-options", actor);

  assert.equal((await review(2, "approved")).status, 403);
  assert.equal((await assign(2)).status, 403);
  assert.equal((await assign(1)).status, 409);
  assert.deepEqual((await chatOptions(2)).data, []);
  context.mock.method(Project, "findOne", async filter => usable(filter) ? project : null);
  const denied = await new Promise(resolve => ask({
    params: { projectCode: "CATALOG" }, body: { session_id: "test", question: "List products" },
    user: { user_id: 2, role: "client" },
  }, { status(code) { this.code = code; return this; }, json() { resolve(this.code); } }));
  assert.equal(denied, 404);

  assert.equal((await review(1, "approved")).data.reviewed_by, 1);
  assert.deepEqual((await chatOptions(3)).data, []);
  assert.equal((await assign(1)).data.username, "recipient");
  assert.equal((await chatOptions(3)).data[0].id, project.id);

  assert.equal((await review(1, "rejected")).data.approval_status, "rejected");
  assert.deepEqual((await chatOptions(3)).data, []);
  assert.equal((await review(1, "approved")).status, 200);
  assert.equal((await request("delete", "/:id/assigned-users/:userId", 1, {
    params: { ...id, userId: "3" },
  })).status, 204);
  assert.deepEqual((await chatOptions(3)).data, []);
});
