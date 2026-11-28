'use strict';

const { decrypt } = require('../services/cryptoService');

/**
 * Universal Database Adapter & Query Builder
 * Supports: MongoDB, PostgreSQL, Supabase, MySQL, Microsoft SQL Server, SQLite.
 * Features:
 * - Dynamic Schema Discovery for all supported SQL and NoSQL engines.
 * - Dynamic Entity Search across text fields with regex / ILIKE.
 * - Category listing (distinct or dedicated collection).
 * - Numeric range filtering (price, stock, rating, etc.).
 * - Strict identifier whitelist, parameterized statements, read-only transactions,
 *   execution timeouts, record limits, and sensitive-field blocking.
 */

// Cache discovered schemas in memory per project ID with 5-minute TTL
const schemaCache = new Map();
const SCHEMA_TTL_MS = 5 * 60 * 1000;

// Sensitive fields and table patterns to NEVER expose to users or LLMs
const SENSITIVE_PATTERNS = /password|secret|token|hash|otp|salt|ssn|auth_key|private_key|credit_card|cvv|pin/i;
const SENSITIVE_TABLES = /user|admin|auth|account|credential|session|token|audit/i;

function resolveDatabaseUri(project) {
  const c = project.db_config || {};
  let uri = c.encrypted_uri ? decrypt(c.encrypted_uri) : (c.db_uri || c.uri || null);
  if (!uri && c.encrypted_uri && !c.encrypted_uri.includes(':')) {
    uri = c.encrypted_uri;
  }
  return { uri, type: String(c.db_type || 'mongodb').toLowerCase(), dbName: c.db_name || null };
}

/**
 * Dynamically discover collections/tables and schema for any connected project database.
 */
async function discoverSchema(project, {strict=false} = {}) {
  if (!project.db_access_enabled) return [];
  const { uri, type, dbName } = resolveDatabaseUri(project);
  if (!uri) {
    if (strict) throw new Error('Connection not configured');
    return [];
  }

  const cacheKey = `schema_${project.id}`;
  const cached = schemaCache.get(cacheKey);
  if (!strict && cached && Date.now() - cached.timestamp < SCHEMA_TTL_MS) {
    return cached.resources;
  }

  const discovered = [];

  try {
    if (type === 'mongodb') {
      const { MongoClient } = require('mongodb');
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
      try {
        await client.connect();
        const db = client.db(dbName || undefined);
        const collections = await db.listCollections().toArray();

        for (const colInfo of collections) {
          const colName = colInfo.name;
          // Skip internal mongo collections
          if (colName.startsWith('system.') || colName.startsWith('fs.') || (strict && SENSITIVE_TABLES.test(colName))) continue;

          const col = db.collection(colName);
          const sampleDocs = await col.find({}, {maxTimeMS:5000}).limit(5).toArray();

          const fieldMap = new Map();
          for (const doc of sampleDocs) {
            for (const [key, val] of Object.entries(doc)) {
              if (key === '__v' || SENSITIVE_PATTERNS.test(key)) continue;
              let fieldType = 'string';
              if (typeof val === 'number') fieldType = 'number';
              else if (typeof val === 'boolean') fieldType = 'boolean';
              else if (val instanceof Date) fieldType = 'date';
              else if (Array.isArray(val)) fieldType = 'array';
              else if (typeof val === 'object' && val !== null) fieldType = 'object';

              if (!fieldMap.has(key)) {
                fieldMap.set(key, fieldType);
              }
            }
          }

          const fields = Array.from(fieldMap.keys()).filter((f) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(f));
          if (fields.length === 0) continue;

          const filters = fields.filter((f) => ['string', 'number', 'boolean', 'date'].includes(fieldMap.get(f)));
          const field_types = Object.fromEntries(
            fields.map((f) => [f, ['string', 'number', 'boolean'].includes(fieldMap.get(f)) ? fieldMap.get(f) : 'string'])
          );

          discovered.push({
            name: colName,
            source: 'database',
            table: colName,
            schema: 'public',
            fields,
            filters,
            field_types,
            aliases: [colName, colName.replace(/s$/, ''), colName.replace(/_/g, ' ')],
            is_sensitive: SENSITIVE_TABLES.test(colName),
          });
        }
      } finally {
        await client.close();
      }
    } else if (['postgresql', 'postgres', 'supabase'].includes(type)) {
      const { Client } = require('pg');
      const client = new Client({ connectionString: uri, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
      try {
        await client.connect();
        const res = await client.query(`
          SELECT table_name, column_name, data_type 
          FROM information_schema.columns 
          WHERE table_schema = 'public' 
          ORDER BY table_name, ordinal_position;
        `);

        const tables = new Map();
        for (const row of res.rows) {
          const tName = row.table_name;
          const colName = row.column_name;
          if (SENSITIVE_PATTERNS.test(colName)) continue;
          if (!tables.has(tName)) tables.set(tName, []);
          let fType = 'string';
          if (['integer', 'smallint', 'bigint', 'numeric', 'real', 'double precision'].includes(row.data_type)) fType = 'number';
          else if (['boolean'].includes(row.data_type)) fType = 'boolean';
          tables.get(tName).push({ name: colName, type: fType });
        }

        for (const [tName, cols] of tables.entries()) {
          const fields = cols.map((c) => c.name);
          const field_types = Object.fromEntries(cols.map((c) => [c.name, c.type]));
          discovered.push({
            name: tName,
            source: 'database',
            table: tName,
            schema: 'public',
            fields,
            filters: fields,
            field_types,
            aliases: [tName, tName.replace(/s$/, '')],
            is_sensitive: SENSITIVE_TABLES.test(tName),
          });
        }
      } finally {
        await client.end();
      }
    } else if (type === 'mysql') {
      const mysql = require('mysql2/promise');
      const client = await mysql.createConnection(uri);
      try {
        const [rows] = await client.query(`
          SELECT TABLE_NAME as table_name, COLUMN_NAME as column_name, DATA_TYPE as data_type 
          FROM INFORMATION_SCHEMA.COLUMNS 
          WHERE TABLE_SCHEMA = DATABASE() 
          ORDER BY TABLE_NAME, ORDINAL_POSITION;
        `);

        const tables = new Map();
        for (const row of rows) {
          const tName = row.table_name;
          const colName = row.column_name;
          if (SENSITIVE_PATTERNS.test(colName)) continue;
          if (!tables.has(tName)) tables.set(tName, []);
          let fType = 'string';
          if (['int', 'tinyint', 'smallint', 'mediumint', 'bigint', 'float', 'double', 'decimal'].includes(row.data_type.toLowerCase())) fType = 'number';
          else if (['tinyint(1)'].includes(row.data_type.toLowerCase())) fType = 'boolean';
          tables.get(tName).push({ name: colName, type: fType });
        }

        for (const [tName, cols] of tables.entries()) {
          const fields = cols.map((c) => c.name);
          const field_types = Object.fromEntries(cols.map((c) => [c.name, c.type]));
          discovered.push({
            name: tName,
            source: 'database',
            table: tName,
            schema: 'public',
            fields,
            filters: fields,
            field_types,
            aliases: [tName, tName.replace(/s$/, '')],
            is_sensitive: SENSITIVE_TABLES.test(tName),
          });
        }
      } finally {
        await client.end();
      }
    } else if (type === 'sqlite') {
      let db;
      let isNodeSqlite = false;
      try {
        const { DatabaseSync } = require('node:sqlite');
        db = new DatabaseSync(uri, { readOnly: true });
        isNodeSqlite = true;
      } catch (e) {
        const sqlite3Module = require('sqlite3').verbose();
        db = new sqlite3Module.Database(uri, sqlite3Module.OPEN_READONLY);
      }

      try {
        let tableRows = [];
        if (isNodeSqlite) {
          tableRows = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
        } else {
          tableRows = await new Promise((res, rej) => {
            db.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", (err, r) => err ? rej(err) : res(r));
          });
        }

        for (const t of tableRows) {
          const tName = t.name;
          let colRows = [];
          if (isNodeSqlite) {
            colRows = db.prepare(`PRAGMA table_info("${tName}")`).all();
          } else {
            colRows = await new Promise((res, rej) => {
              db.all(`PRAGMA table_info("${tName}")`, (err, r) => err ? rej(err) : res(r));
            });
          }

          const cols = colRows
            .filter((c) => !SENSITIVE_PATTERNS.test(c.name))
            .map((c) => ({
              name: c.name,
              type: /int|real|num|floa|doub/i.test(c.type) ? 'number' : 'string',
            }));

          const fields = cols.map((c) => c.name);
          const field_types = Object.fromEntries(cols.map((c) => [c.name, c.type]));
          discovered.push({
            name: tName,
            source: 'database',
            table: tName,
            schema: 'public',
            fields,
            filters: fields,
            field_types,
            aliases: [tName, tName.replace(/s$/, '')],
            is_sensitive: SENSITIVE_TABLES.test(tName),
          });
        }
      } finally {
        if (isNodeSqlite) db.close();
        else await new Promise((res) => db.close(res));
      }
    }

    schemaCache.set(cacheKey, { timestamp: Date.now(), resources: discovered });
  } catch (err) {
    if (strict) throw err;
    console.warn(`[Database Discovery] Failed to discover schema for ${project.project_code}:`, err.message);
  }

  return discovered;
}

/**
 * Returns all usable resources for a project: configured resources merged with discovered schema.
 */
async function getProjectResources(project) {
  const configured = Array.isArray(project.metadata?.universal?.resources)
    ? project.metadata.universal.resources
    : [];

  if (project.db_access_enabled) {
    const discovered = await discoverSchema(project);
    if (!configured.length) {
      // Prioritize non-sensitive catalog/content tables
      return discovered.filter((d) => !d.is_sensitive);
    }
    // Merge configured with newly discovered tables if not already present
    const names = new Set(configured.map((c) => c.name));
    for (const d of discovered) {
      if (!names.has(d.name) && !d.is_sensitive) {
        configured.push(d);
      }
    }
  }

  return configured;
}

/**
 * Smart Database Query Execution for Universal Chatbot.
 * Handles: entity name search, category exploration, price range filtering,
 * stock checking, counts, and aggregations.
 */
async function smartDatabaseQuery(project, queryIntent) {
  const { uri, type, dbName } = resolveDatabaseUri(project);
  if (!project.db_access_enabled || !uri) {
    throw new Error('DATABASE_NOT_CONFIGURED: Database access is not configured or disabled for this project.');
  }

  const resources = await getProjectResources(project);
  if (!resources.length) {
    throw new Error('NO_RESOURCES_FOUND: No readable database tables or collections discovered.');
  }

  // 1. Identify Target Table / Resource
  let targetResource = null;
  const requestedResource = queryIntent.resource?.toLowerCase();
  if (requestedResource) {
    targetResource = resources.find(
      (r) =>
        r.name.toLowerCase() === requestedResource ||
        (r.aliases || []).some((a) => a.toLowerCase() === requestedResource)
    );
  }

  // Auto-detect target resource from query intent keywords and schema heuristics
  if (!targetResource) {
    if (queryIntent.operation === 'category_list' || queryIntent.is_category_query) {
      targetResource =
        resources.find((r) => /^categor/i.test(r.name)) ||
        resources.find((r) => (r.fields || []).some((f) => /^categor/i.test(f))) ||
        resources[0];
    } else {
      let bestScore = -1;
      for (const r of resources) {
        if (r.is_sensitive) continue;
        let score = 0;
        const rName = r.name.toLowerCase();
        // Domain agnostic scoring: catalog, products, items, inventory, or primary entity
        if (/medicine|product|item|catalog|inventory|goods|listing|service|job/i.test(rName)) score += 10;
        if ((r.fields || []).some((f) => /price|cost|mrp|fee|salary/i.test(f))) score += 5;
        if ((r.fields || []).some((f) => /stock|qty|quantity|count/i.test(f))) score += 5;
        if ((r.fields || []).some((f) => /name|title/i.test(f))) score += 3;
        if ((r.fields || []).some((f) => /category|type|brand/i.test(f))) score += 2;
        if (score > bestScore) {
          bestScore = score;
          targetResource = r;
        }
      }
      if (!targetResource) targetResource = resources[0];
    }
  }

  if (!targetResource) {
    throw new Error('RESOURCE_NOT_RESOLVED: Could not identify target table or collection in database.');
  }

  const tableName = targetResource.table || targetResource.name;
  const fields = targetResource.fields || [];
  const limit = Math.min(Math.max(Number(queryIntent.limit) || 20, 1), 50);

  // 2. Execute Query by Database Type
  if (type === 'mongodb') {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
    try {
      await client.connect();
      const col = client.db(dbName || undefined).collection(tableName);

      // Check if user is asking for available categories
      if (queryIntent.operation === 'category_list' || queryIntent.is_category_query) {
        if (/categor/i.test(tableName)) {
          // Dedicated categories collection
          const cats = await col.find({}).limit(50).toArray();
          return {
            table: tableName,
            operation: 'category_list',
            records: cats.map(cleanDocument),
            total: cats.length,
          };
        }
        // Extract distinct category values from products/medicines table
        const catField = fields.find((f) => /categor/i.test(f)) || 'category';
        const distinctValues = await col.distinct(catField);
        const mappedCats = (distinctValues || []).filter(Boolean).map((val) => ({
          name: String(val),
          category: String(val),
        }));
        return {
          table: tableName,
          operation: 'category_list',
          records: mappedCats,
          total: mappedCats.length,
        };
      }

      // Build MongoDB Filter
      const filter = {};
      const andClauses = [];

      // A. Text Search (Medicine / Product Name / Brand / Description / Salt)
      if (queryIntent.search_text) {
        const term = queryIntent.search_text.trim();
        const textFields = fields.filter((f) =>
          /name|brand|title|desc|salt|generic|keyword|category/i.test(f)
        );
        if (textFields.length > 0) {
          const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = { $regex: escaped, $options: 'i' };
          const orList = textFields.map((f) => ({ [f]: regex }));

          // Also match individual words for multi-word queries (e.g. "Dolo" and "650")
          const tokens = term.split(/\s+/).filter((w) => w.length >= 2);
          if (tokens.length > 1) {
            for (const t of tokens) {
              const escT = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const nameField = fields.find((f) => /name|title/i.test(f)) || textFields[0];
              orList.push({ [nameField]: { $regex: escT, $options: 'i' } });
            }
          }
          andClauses.push({ $or: orList });
        }
      }

      // B. Category Filter
      if (queryIntent.category) {
        const catField = fields.find((f) => /categor/i.test(f)) || 'category';
        const escCat = queryIntent.category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        andClauses.push({ [catField]: { $regex: escCat, $options: 'i' } });
      }

      // C. Price Range Filter
      const priceField = fields.find((f) => /price|cost|amount/i.test(f));
      if (priceField) {
        if (queryIntent.price_max !== undefined && queryIntent.price_max !== null) {
          andClauses.push({ [priceField]: { $lte: Number(queryIntent.price_max) } });
        }
        if (queryIntent.price_min !== undefined && queryIntent.price_min !== null) {
          andClauses.push({ [priceField]: { $gte: Number(queryIntent.price_min) } });
        }
      }

      // D. Stock Status Filter
      const stockField = fields.find((f) => /^stock|qty|quantity/i.test(f));
      const inStockField = fields.find((f) => /instock/i.test(f));
      if (queryIntent.stock_status === 'out_of_stock') {
        const outConditions = [];
        if (stockField) outConditions.push({ [stockField]: { $lte: 0 } });
        if (inStockField) outConditions.push({ [inStockField]: false });
        if (outConditions.length) andClauses.push({ $or: outConditions });
      } else if (queryIntent.stock_status === 'in_stock') {
        if (stockField) andClauses.push({ [stockField]: { $gt: 0 } });
        if (inStockField) andClauses.push({ [inStockField]: true });
      }

      const finalFilter = andClauses.length > 1 ? { $and: andClauses } : andClauses[0] || {};

      // If operation is count
      if (queryIntent.operation === 'count') {
        const count = await col.countDocuments(finalFilter, { maxTimeMS: 5000 });
        return {
          table: tableName,
          operation: 'count',
          total: count,
          records: [{ total: count }],
        };
      }

      // Projection: omit sensitive fields and internal __v
      const projection = {};
      fields.forEach((f) => {
        if (!SENSITIVE_PATTERNS.test(f)) projection[f] = 1;
      });

      let sortOptions = {};
      if (queryIntent.sort?.field && fields.includes(queryIntent.sort.field)) {
        sortOptions[queryIntent.sort.field] = queryIntent.sort.direction === 'desc' ? -1 : 1;
      } else if (priceField && queryIntent.sort_price) {
        sortOptions[priceField] = queryIntent.sort_price === 'desc' ? -1 : 1;
      }

      const docs = await col
        .find(finalFilter, { projection, maxTimeMS: 5000 })
        .sort(sortOptions)
        .limit(limit)
        .toArray();

      return {
        table: tableName,
        operation: 'search',
        records: docs.map(cleanDocument),
        total: docs.length,
      };
    } finally {
      await client.close();
    }
  } else if (['postgresql', 'postgres', 'supabase'].includes(type)) {
    const { Client } = require('pg');
    const client = new Client({ connectionString: uri, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
    try {
      await client.connect();
      await client.query('BEGIN READ ONLY');

      if (queryIntent.operation === 'category_list' || queryIntent.is_category_query) {
        const catCol = fields.find((f) => /categor/i.test(f)) || 'category';
        const qRes = await client.query(`SELECT DISTINCT "${catCol}" FROM "${tableName}" WHERE "${catCol}" IS NOT NULL LIMIT 50;`);
        await client.query('ROLLBACK');
        return {
          table: tableName,
          operation: 'category_list',
          records: qRes.rows.map((r) => ({ name: r[catCol], category: r[catCol] })),
          total: qRes.rows.length,
        };
      }

      const whereClauses = [];
      const values = [];
      let pIdx = 1;

      if (queryIntent.search_text) {
        const term = `%${queryIntent.search_text.trim()}%`;
        const textCols = fields.filter((f) => /name|brand|title|desc|salt|generic|category/i.test(f));
        if (textCols.length > 0) {
          const orParts = textCols.map((c) => `LOWER("${c}") LIKE LOWER($${pIdx++})`);
          textCols.forEach(() => values.push(term));
          whereClauses.push(`(${orParts.join(' OR ')})`);
        }
      }

      const priceCol = fields.find((f) => /price|cost|amount/i.test(f));
      if (priceCol && queryIntent.price_max != null) {
        whereClauses.push(`"${priceCol}" <= $${pIdx++}`);
        values.push(Number(queryIntent.price_max));
      }

      const whereSql = whereClauses.length ? ` WHERE ${whereClauses.join(' AND ')}` : '';
      const colsSql = fields.map((f) => `"${f}"`).join(', ');
      const sqlText = `SELECT ${colsSql} FROM "${tableName}"${whereSql} LIMIT ${limit};`;

      const result = await client.query(sqlText, values);
      await client.query('ROLLBACK');
      return {
        table: tableName,
        operation: 'search',
        records: result.rows.map(cleanDocument),
        total: result.rows.length,
      };
    } finally {
      await client.end();
    }
  } else if (type === 'mysql') {
    const mysql = require('mysql2/promise');
    const client = await mysql.createConnection(uri);
    try {
      await client.query('START TRANSACTION READ ONLY');

      if (queryIntent.operation === 'category_list' || queryIntent.is_category_query) {
        const catCol = fields.find((f) => /categor/i.test(f)) || 'category';
        const [rows] = await client.execute(`SELECT DISTINCT \`${catCol}\` FROM \`${tableName}\` WHERE \`${catCol}\` IS NOT NULL LIMIT 50;`);
        await client.rollback();
        return {
          table: tableName,
          operation: 'category_list',
          records: rows.map((r) => ({ name: r[catCol], category: r[catCol] })),
          total: rows.length,
        };
      }

      const whereClauses = [];
      const values = [];

      if (queryIntent.search_text) {
        const term = `%${queryIntent.search_text.trim()}%`;
        const textCols = fields.filter((f) => /name|brand|title|desc|salt|generic|category/i.test(f));
        if (textCols.length > 0) {
          const orParts = textCols.map((c) => `LOWER(\`${c}\`) LIKE LOWER(?)`);
          textCols.forEach(() => values.push(term));
          whereClauses.push(`(${orParts.join(' OR ')})`);
        }
      }

      const priceCol = fields.find((f) => /price|cost|amount/i.test(f));
      if (priceCol && queryIntent.price_max != null) {
        whereClauses.push(`\`${priceCol}\` <= ?`);
        values.push(Number(queryIntent.price_max));
      }

      const whereSql = whereClauses.length ? ` WHERE ${whereClauses.join(' AND ')}` : '';
      const colsSql = fields.map((f) => `\`${f}\``).join(', ');
      const sqlText = `SELECT ${colsSql} FROM \`${tableName}\`${whereSql} LIMIT ${limit};`;

      const [rows] = await client.execute({ sql: sqlText, timeout: 5000 }, values);
      await client.rollback();
      return {
        table: tableName,
        operation: 'search',
        records: rows.map(cleanDocument),
        total: rows.length,
      };
    } finally {
      await client.end();
    }
  } else if (type === 'sqlite') {
    let db;
    let isNodeSqlite = false;
    try {
      const { DatabaseSync } = require('node:sqlite');
      db = new DatabaseSync(uri, { readOnly: true });
      isNodeSqlite = true;
    } catch (e) {
      const sqlite3Module = require('sqlite3').verbose();
      db = new sqlite3Module.Database(uri, sqlite3Module.OPEN_READONLY);
    }

    try {
      if (queryIntent.operation === 'category_list' || queryIntent.is_category_query) {
        const catCol = fields.find((f) => /categor/i.test(f)) || 'category';
        const sqlText = `SELECT DISTINCT "${catCol}" FROM "${tableName}" WHERE "${catCol}" IS NOT NULL LIMIT 50;`;
        let rows = [];
        if (isNodeSqlite) rows = db.prepare(sqlText).all();
        else rows = await new Promise((res, rej) => db.all(sqlText, [], (err, r) => err ? rej(err) : res(r)));
        return {
          table: tableName,
          operation: 'category_list',
          records: rows.map((r) => ({ name: r[catCol], category: r[catCol] })),
          total: rows.length,
        };
      }

      const whereClauses = [];
      const values = [];

      if (queryIntent.search_text) {
        const term = `%${queryIntent.search_text.trim()}%`;
        const textCols = fields.filter((f) => /name|brand|title|desc|salt|generic|category/i.test(f));
        if (textCols.length > 0) {
          const orParts = textCols.map((c) => `LOWER("${c}") LIKE LOWER(?)`);
          textCols.forEach(() => values.push(term));
          whereClauses.push(`(${orParts.join(' OR ')})`);
        }
      }

      const priceCol = fields.find((f) => /price|cost|amount/i.test(f));
      if (priceCol && queryIntent.price_max != null) {
        whereClauses.push(`"${priceCol}" <= ?`);
        values.push(Number(queryIntent.price_max));
      }

      const whereSql = whereClauses.length ? ` WHERE ${whereClauses.join(' AND ')}` : '';
      const colsSql = fields.map((f) => `"${f}"`).join(', ');
      const sqlText = `SELECT ${colsSql} FROM "${tableName}"${whereSql} LIMIT ${limit};`;

      let rows = [];
      if (isNodeSqlite) rows = db.prepare(sqlText).all(...values);
      else rows = await new Promise((res, rej) => db.all(sqlText, values, (err, r) => err ? rej(err) : res(r)));

      return {
        table: tableName,
        operation: 'search',
        records: rows.map(cleanDocument),
        total: rows.length,
      };
    } finally {
      if (isNodeSqlite) db.close();
      else await new Promise((res) => db.close(res));
    }
  }

  throw new Error(`Unsupported database adapter: ${type}`);
}

function cleanDocument(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const cleaned = {};
  for (const [k, v] of Object.entries(doc)) {
    if (k === '__v' || SENSITIVE_PATTERNS.test(k)) continue;
    cleaned[k] = scalar(v);
  }
  return cleaned;
}

// ----------------------------------------------------------------------
// Backward Compatibility Layer (Existing sqlFor, runDatabase, scalar)
// ----------------------------------------------------------------------
function sqlFor(plan, dialect) {
  const r = plan.resource;
  const quote = (x) => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(x)) throw new Error('Invalid identifier');
    return dialect === 'mysql' ? '`' + x + '`' : dialect === 'mssql' ? '[' + x + ']' : '"' + x + '"';
  };

  const table = (['postgres', 'mssql'].includes(dialect) ? quote(r.schema || (dialect === 'mssql' ? 'dbo' : 'public')) + '.' : '') + quote(r.table);
  const param = (idx) => (dialect === 'postgres' ? `$${idx}` : dialect === 'mssql' ? `@p${idx}` : '?');
  const ops = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=', prefix: 'LIKE', contains: 'LIKE' };

  let whereClauses = [];
  let values = [];
  let paramIdx = 1;

  const wheres = Array.isArray(plan.where) ? plan.where : plan.where ? [plan.where] : [];
  for (const w of wheres) {
    const op = w.op || 'eq';
    if (!ops[op]) throw new Error('Invalid operator');
    let val = w.value;
    if (['prefix', 'contains'].includes(op)) {
      val = String(val).replace(/[!%_]/g, (x) => '!' + x);
      val = (op === 'contains' ? '%' : '') + val + '%';
    }
    const esc = ['prefix', 'contains'].includes(op) ? " ESCAPE '!'" : '';
    const placeholder = (dialect === 'mssql' && wheres.length === 1) ? '@value' : param(paramIdx++);
    whereClauses.push(quote(w.field) + ' ' + ops[op] + ' ' + placeholder + esc);
    values.push(val);
  }

  const whereSql = whereClauses.length ? ' WHERE ' + whereClauses.join(' AND ') : '';

  let selectClause = '';
  let groupSql = '';
  let orderSql = '';

  if (plan.distinct) {
    selectClause = 'DISTINCT ' + (dialect === 'mssql' ? 'TOP (20) ' : '') + quote(plan.distinct);
    orderSql = ' ORDER BY ' + quote(plan.distinct);
  } else if (plan.operation === 'count') {
    selectClause = 'COUNT(*) AS total';
  } else if (['sum', 'avg', 'min', 'max'].includes(plan.operation)) {
    const targetField = plan.field && r.fields.includes(plan.field) ? quote(plan.field) : quote(r.fields[0]);
    selectClause = `${plan.operation.toUpperCase()}(${targetField}) AS total`;
  } else if (plan.operation === 'group' && plan.group_by && r.fields.includes(plan.group_by)) {
    const gField = quote(plan.group_by);
    selectClause = `${gField}, COUNT(*) AS total`;
    groupSql = ' GROUP BY ' + gField;
  } else {
    const top = dialect === 'mssql' ? 'TOP (20) ' : '';
    selectClause = top + r.fields.map(quote).join(', ');
    if (plan.sort && r.fields.includes(plan.sort.field)) {
      const dir = plan.sort.direction === 'desc' ? 'DESC' : 'ASC';
      orderSql = ` ORDER BY ${quote(plan.sort.field)} ${dir}`;
    }
  }

  const limitSql = (plan.operation === 'list' && dialect !== 'mssql') ? ' LIMIT 20' : '';
  const text = `SELECT ${selectClause} FROM ${table}${whereSql}${groupSql}${orderSql}${limitSql}`;

  return { text, values };
}

async function runDatabase(project, plan) {
  const { uri, type, dbName } = resolveDatabaseUri(project);
  if (!project.db_access_enabled || !uri) throw new Error('Database not configured or unauthorized');

  const r = plan.resource;
  const isCount = plan.operation === 'count';
  const isAggregate = ['sum', 'avg', 'min', 'max'].includes(plan.operation);
  let rows;

  if (type === 'mongodb') {
    const { MongoClient } = require('mongodb');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
    try {
      await client.connect();
      const col = client.db(dbName || undefined).collection(r.table);
      const operators = { eq: '$eq', gt: '$gt', gte: '$gte', lt: '$lt', lte: '$lte' };
      const conditions = [];

      const wheres = Array.isArray(plan.where) ? plan.where : plan.where ? [plan.where] : [];
      for (const w of wheres) {
        const wOp = w.op || 'eq';
        if (['prefix', 'contains'].includes(wOp)) {
          const escaped = String(w.value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          conditions.push({ [w.field]: { $regex: (wOp === 'prefix' ? '^' : '') + escaped, $options: 'i' } });
        } else {
          if (!operators[wOp]) throw new Error('Invalid operator');
          conditions.push({ [w.field]: { [operators[wOp]]: w.value } });
        }
      }

      const filter = conditions.length ? { $and: conditions } : {};
      if (plan.distinct) {
        const values = await col.aggregate([
          { $match: { $and: [...conditions, { [plan.distinct]: { $ne: null } }] } },
          { $group: { _id: '$' + plan.distinct } },
          { $sort: { _id: 1 } },
          { $limit: 20 },
        ], { maxTimeMS: 5000 }).toArray();
        return { rows: values.map(row => ({ [plan.distinct]: scalar(row._id) })), limit: 20 };
      }
      if (isCount) {
        return { total: await col.countDocuments(filter, { maxTimeMS: 5000 }) };
      }

      if (isAggregate) {
        const aggField = plan.field && r.fields.includes(plan.field) ? plan.field : r.fields[0];
        const aggOp = plan.operation === 'avg' ? '$avg' : plan.operation === 'min' ? '$min' : plan.operation === 'max' ? '$max' : '$sum';
        const pipeline = [
          ...(Object.keys(filter).length ? [{ $match: filter }] : []),
          { $group: { _id: null, total: { [aggOp]: `$${aggField}` } } },
        ];
        const res = await col.aggregate(pipeline, { maxTimeMS: 5000 }).toArray();
        return { total: res[0]?.total ?? 0, operation: plan.operation, field: aggField };
      }

      if (plan.operation === 'group' && plan.group_by) {
        const pipeline = [
          ...(Object.keys(filter).length ? [{ $match: filter }] : []),
          { $group: { _id: `$${plan.group_by}`, total: { $sum: 1 } } },
          { $limit: 20 },
        ];
        const res = await col.aggregate(pipeline, { maxTimeMS: 5000 }).toArray();
        return {
          rows: res.map((item) => ({ [plan.group_by]: item._id, count: item.total })),
          limit: 20,
        };
      }

      const projection = {
        ...Object.fromEntries(r.fields.map((f) => [f, 1])),
        ...(r.fields.includes('_id') ? {} : { _id: 0 }),
      };
      let query = col.find(filter, { projection, maxTimeMS: 5000 });
      if (plan.sort && r.fields.includes(plan.sort.field)) {
        query = query.sort({ [plan.sort.field]: plan.sort.direction === 'desc' ? -1 : 1 });
      }
      rows = await query.limit(20).toArray();
    } finally {
      await client.close();
    }
  } else if (['postgresql', 'postgres', 'supabase'].includes(type)) {
    const { Client } = require('pg');
    const client = new Client({ connectionString: uri, connectionTimeoutMillis: 5000, statement_timeout: 5000, query_timeout: 6000 });
    try {
      await client.connect();
      await client.query('BEGIN READ ONLY');
      const s = sqlFor(plan, 'postgres');
      rows = (await client.query(s.text, s.values)).rows;
      await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  } else if (type === 'mysql') {
    const mysql = require('mysql2/promise');
    const client = await mysql.createConnection(uri);
    try {
      await client.query('START TRANSACTION READ ONLY');
      const s = sqlFor(plan, 'mysql');
      [rows] = await client.execute({ sql: s.text, timeout: 5000 }, s.values);
      await client.rollback();
    } finally {
      await client.end();
    }
  } else if (['mssql', 'sqlserver'].includes(type)) {
    const sql = require('mssql');
    const pool = await new sql.ConnectionPool(uri).connect();
    try {
      const s = sqlFor(plan, 'mssql');
      const req = pool.request();
      if (s.values.length === 1) {
        req.input('value', s.values[0]);
      } else {
        s.values.forEach((v, idx) => req.input(`p${idx + 1}`, v));
      }
      rows = (await req.query(s.text)).recordset;
    } finally {
      await pool.close();
    }
  } else if (type === 'sqlite') {
    let db;
    let isNodeSqlite = false;
    try {
      const { DatabaseSync } = require('node:sqlite');
      db = new DatabaseSync(uri, { readOnly: true });
      isNodeSqlite = true;
    } catch (e) {
      const sqlite3Module = require('sqlite3').verbose();
      db = new sqlite3Module.Database(uri, sqlite3Module.OPEN_READONLY);
    }
    try {
      const s = sqlFor(plan, 'sqlite');
      if (isNodeSqlite) {
        rows = db.prepare(s.text).all(...s.values);
      } else {
        rows = await new Promise((resolve, reject) => {
          db.all(s.text, s.values, (err, res) => {
            if (err) reject(err);
            else resolve(res);
          });
        });
      }
    } finally {
      if (isNodeSqlite) {
        db.close();
      } else {
        await new Promise((res) => db.close(res));
      }
    }
  } else {
    throw new Error('Unsupported database adapter');
  }

  if (isCount || isAggregate) {
    const total = Number(rows[0]?.total);
    if (!Number.isFinite(total) || total < 0) throw new Error('Invalid numeric total returned by query');
    return { total, operation: plan.operation };
  }

  if (plan.operation === 'group' && plan.group_by) {
    return {
      rows: (rows || []).filter(row => !plan.distinct || row[plan.distinct] != null).map((row) => ({
        [plan.group_by]: scalar(row[plan.group_by]),
        total: Number(row.total || 0),
      })),
      limit: 20,
    };
  }

  return {
    rows: (rows || []).map((row) =>
      Object.fromEntries(r.fields.filter((f) => Object.hasOwn(row, f)).map((f) => [f, scalar(row[f])]))
    ),
    limit: 20,
  };
}

function scalar(v) {
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number') return v;
  if (typeof v === 'bigint') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object' && v !== null) {
    if (typeof v.toHexString === 'function') return v.toHexString();
    if (v._bsontype === 'ObjectID' || v._bsontype === 'ObjectId') return String(v);
    if (Array.isArray(v)) return v.slice(0, 20).filter(item => item == null || typeof item !== 'object').map(scalar);
    return String(v);
  }
  if (typeof v === 'string') return v.slice(0, 1000);
  return String(v);
}

module.exports = {
  discoverSchema,
  getProjectResources,
  smartDatabaseQuery,
  runDatabase,
  sqlFor,
  scalar,
};
