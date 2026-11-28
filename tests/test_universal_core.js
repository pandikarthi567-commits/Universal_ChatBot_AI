const assert = require('node:assert/strict');
process.env.ENCRYPTION_KEY = 'test-only-key-123456789012345678901234567890';
const { plan, validateResources } = require('../backend/universal/planner');
const { sqlFor, runDatabase } = require('../backend/universal/database');
const { encrypt } = require('../backend/services/cryptoService');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

async function createSqliteDb(file, sql) {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(file);
    db.exec(sql);
    db.close();
  } catch (e) {
    let sqlite3;
    try {
      sqlite3 = require('sqlite3').verbose();
    } catch (e2) {
      sqlite3 = require('../backend/node_modules/sqlite3').verbose();
    }
    await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(file, (err) => {
        if (err) return reject(err);
        db.exec(sql, (err2) => {
          if (err2) return reject(err2);
          db.close(resolve);
        });
      });
    });
  }
}

const resources = validateResources([{
  name: 'products',
  source: 'database',
  table: 'products',
  fields: ['name', 'qty'],
  filters: ['qty'],
  field_types: { qty: 'number' },
  aliases: ['பொருட்கள்']
}]);

(async () => {
  const p = plan('How many products?', resources);
  assert.equal(p.operation, 'count');
  assert.equal(plan('delete products', resources).kind, 'unsupported');
  assert.equal(plan('count products this month', resources).kind, 'clarify');
  assert.equal(plan('count products qty = 2', resources).where.value, 2);
  assert.equal(plan('எத்தனை பொருட்கள்', resources).operation, 'count');
  assert.throws(() => validateResources([{ ...resources[0], fields: ['password'] }]));

  let q = sqlFor(plan('list products qty = 2', resources), 'postgres');
  assert.deepEqual(q.values, [2]);
  assert.match(q.text, /\$1/);
  assert.match(sqlFor(p, 'mysql').text, /COUNT/);
  assert.match(sqlFor(plan('list products', resources), 'mssql').text, /TOP \(20\)/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'universal-'));
  try {
    const file = path.join(dir, 'demo.sqlite');
    await createSqliteDb(file, "create table products(name text,qty integer);insert into products values('A',2),('B',3)");
    const project = { db_access_enabled: true, db_config: { db_type: 'sqlite', encrypted_uri: encrypt(file) } };
    assert.deepEqual(await runDatabase(project, p), { total: 2, operation: 'count' });
    assert.deepEqual(await runDatabase(project, plan('list products qty = 2', resources)), { rows: [{ name: 'A', qty: 2 }], limit: 20 });
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('Universal core: all 11 assertions passed (including real SQLite count/list).');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
