'use strict';

const stop = new Set(
  'how many what is are the a an of in on for me please show list get give tell about count total all available find data records details iruku irukka ethana evlo எத்தனை என்ன உள்ளன காட்டு'.split(
    ' '
  )
);

function words(s) {
  return (
    String(s || '')
      .normalize('NFKC')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) || []
  );
}

function stem(s) {
  return s.length > 4 && s.endsWith('ies')
    ? s.slice(0, -3) + 'y'
    : s.length > 3 && s.endsWith('s')
    ? s.slice(0, -1)
    : s;
}

function tokens(s) {
  return new Set(words(s).filter((x) => !stop.has(x)).map(stem));
}

function rank(question, resources) {
  const q = tokens(question);
  return resources
    .map((r) => ({
      r,
      score: [...tokens([r.name, ...(r.aliases || [])].join(' '))].filter((t) => q.has(t)).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * Deterministic Query Planner for Core Tests
 */
function plan(question, resources, previous) {
  const q = String(question).trim();
  if (
    /\b(delete|drop|truncate|insert|update|modify|remove|execute|alter|transfer|purchase|create|cancel)\b/i.test(
      q
    )
  ) {
    return { kind: 'unsupported' };
  }

  const ranked = rank(q, resources);
  let r = ranked[0]?.r;
  if (ranked.length > 1 && ranked[0].score === ranked[1].score) return { kind: 'clarify' };
  if (!r && /\b(it|its|them|those|same|their)\b/i.test(q)) r = resources.find((x) => x.name === previous);
  if (!r) return { kind: 'knowledge' };

  const count =
    /\b(how many|count|total number|number of|ethana|evlo|ettana)\b|எத்தனை|எவ்வளவு/iu.test(q);
  const list = /\b(list|show|display|get|give|all|details|records)\b|காட்டு|பட்டியல்/iu.test(q);
  const filter =
    /\b(where|with|between|before|after|today|yesterday|month|year|week|last|this|greater|less|above|below|under|only|from|named|called|status|active|inactive|pending|completed|stock)\b/iu.test(
      q
    );

  // Explicit field = value equality
  const matches = [
    ...q.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s,;]+))/g),
  ];
  let where = null;
  if (matches.length === 1) {
    const m = matches[0];
    const field = m[1];
    if (!(r.filters || []).includes(field)) return { kind: 'clarify' };
    const raw = m[2] ?? m[3] ?? m[4];
    let value = raw;
    const type = r.field_types?.[field];
    if (type === 'number') {
      value = Number(raw);
      if (!Number.isFinite(value)) return { kind: 'clarify' };
    }
    if (type === 'boolean') {
      if (!/^(true|false)$/i.test(raw)) return { kind: 'clarify' };
      value = raw.toLowerCase() === 'true';
    }
    where = { field, value };
  }

  const residual = q.replace(
    /\b[A-Za-z_][A-Za-z0-9_]*\s*=\s*(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;]+)/g,
    ''
  );
  const recognized = tokens([r.name, ...(r.aliases || [])].join(' '));
  const extra = [...tokens(residual)].filter(
    (t) =>
      !recognized.has(t) &&
      ![
        'number',
        'total',
        'currently',
        'current',
        'database',
        'record',
        'row',
        'it',
        'its',
        'them',
        'those',
        'same',
        'their',
        'where',
        'with',
        'and',
      ].includes(t)
  );

  if (
    matches.length > 1 ||
    (filter && !where) ||
    /\b(sum|average|mean|maximum|minimum|highest|lowest|top|latest|recent|first|oldest|sort|group)\b/i.test(
      residual
    ) ||
    extra.length
  ) {
    return { kind: 'clarify', resource: r };
  }

  if (!count && !list) return { kind: 'clarify', resource: r };
  return { kind: 'query', resource: r, operation: count ? 'count' : 'list', where };
}

/**
 * Validates resources structure
 */
function validateResources(items) {
  if (!Array.isArray(items) || items.length > 100) {
    throw new Error('resources must be an array of up to 100 items');
  }
  const names = new Set();
  const id = /^[A-Za-z_][A-Za-z0-9_]*$/;
  const forbidden = /password|secret|token|credential|api.?key|hash|ssn|salary|private/i;

  return items.map((x) => {
    if (!x || typeof x.name !== 'string' || !id.test(x.name) || names.has(x.name) || !['database', 'api'].includes(x.source)) {
      throw new Error('Invalid or duplicate resource');
    }
    names.add(x.name);
    const fields = x.fields || [];
    const filters = x.filters || [];
    if (
      !Array.isArray(fields) ||
      !fields.length ||
      fields.length > 30 ||
      fields.some((f) => !id.test(f) || forbidden.test(f)) ||
      !Array.isArray(filters) ||
      filters.some((f) => !fields.includes(f))
    ) {
      throw new Error('Invalid or sensitive fields');
    }
    if (
      x.source === 'database' &&
      (typeof x.table !== 'string' || !id.test(x.table) || forbidden.test(x.table) || !id.test(x.schema || 'public'))
    ) {
      throw new Error('Invalid database table/schema');
    }
    if (x.source === 'api' && (!Number.isSafeInteger(x.endpoint_id) || x.endpoint_id < 1)) {
      throw new Error('Approved endpoint_id required');
    }
    const aliases = x.aliases || [];
    if (
      !Array.isArray(aliases) ||
      aliases.length > 30 ||
      aliases.some((a) => typeof a !== 'string' || a.length > 100)
    ) {
      throw new Error('Invalid aliases');
    }
    const field_types = x.field_types || {};
    if (
      Object.entries(field_types).some(
        ([k, v]) => !filters.includes(k) || !['string', 'number', 'boolean'].includes(v)
      )
    ) {
      throw new Error('Invalid field types');
    }
    return {
      name: x.name,
      source: x.source,
      table: x.table,
      schema: x.schema || undefined,
      endpoint_id: x.endpoint_id,
      fields: [...new Set(fields)],
      filters: [...new Set(filters)],
      aliases,
      field_types,
    };
  });
}

/**
 * Universal NLP & Intent Analyzer for Database-First Retrieval.
 * Identifies question intent, entity names, categories, price ceilings, stock conditions,
 * and determines whether the question should query the database (Priority 1).
 */
function analyzeQuestionIntent(question, resources = []) {
  const raw = String(question || '').trim();
  const lower = raw.toLowerCase();

  // Language detection hint
  const hasTamil = /[\u0B80-\u0BFF]/.test(raw);
  const hasTanglish =
    /\b(enna|epdi|irukku|iruku|irukka|sollu|kaatu|kaatunga|kodu|vilai|evlo|ethana|venum|panna|rooba|kulla|paracetamol|marunthu)\b/i.test(
      lower
    );
  const language = hasTamil ? 'ta' : hasTanglish ? 'tanglish' : 'en';

  // 1. Detect Category Query ("What categories are available?", "show categories", "enna categories iruku")
  const isCategoryQuery =
    /\b(categor(?:y|ies)|types of (?:medicines?|products?|items?)|departments?|list of categories|available categories|all categories)\b/i.test(
      lower
    ) || /\b(?:category|categories)\b.*\b(?:sollu|kaatu|irukku|irukka|list)\b/i.test(lower);

  // 2. Detect Count Query ("How many medicines are available?", "count of items", "ethana marunthu iruku")
  const isCountQuery =
    /\b(how many|count of|total number|number of|ethana|evlo|ettana)\b/i.test(lower) ||
    /எத்தனை|எவ்வளவு/u.test(raw);

  // 3. Detect Stock Filter ("Which products are out of stock?", "in stock")
  let stockStatus = null;
  if (
    /\b(out of stock|zero stock|stock illatha|illai|theenthurucha|theendhurucha|not available|unavailable)\b/i.test(
      lower
    )
  ) {
    stockStatus = 'out_of_stock';
  } else if (
    !isCategoryQuery &&
    /\b(in stock|stock irukka|have stock|stock balance|in-stock)\b/i.test(lower)
  ) {
    stockStatus = 'in_stock';
  }

  // 4. Detect Price Filter ("medicines under 100 rupees", "less than 50", "below 200", "100 rooba kulla")
  let priceMax = null;
  let priceMin = null;
  const priceUnderMatch =
    lower.match(/\b(?:under|below|less than|within|upto|up to)\s*₹?\s*(\d+(?:\.\d+)?)/i) ||
    lower.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rs|inr|rooba|ruba|bucks)?\s*(?:kulla|below|under)/i);
  if (priceUnderMatch && priceUnderMatch[1]) {
    priceMax = Number(priceUnderMatch[1]);
  }

  const priceAboveMatch = lower.match(
    /\b(?:above|greater than|more than|over)\s*₹?\s*(\d+(?:\.\d+)?)/i
  );
  if (priceAboveMatch && priceAboveMatch[1]) {
    priceMin = Number(priceAboveMatch[1]);
  }

  // 5. Detect Symptom / Health Condition / Category Shortcuts
  let detectedCategory = null;
  const symptomCategories = {
    fever: 'Pain Relief',
    cold: 'Allergy Care',
    cough: 'Allergy Care',
    headache: 'Pain Relief',
    pain: 'Pain Relief',
    infection: 'Antibiotics',
    acidity: 'Gastro Care',
    gas: 'Gastro Care',
    stomach: 'Gastro Care',
    diabetes: 'Diabetes Care',
    sugar: 'Diabetes Care',
    bp: 'Cardiac Care',
    heart: 'Cardiac Care',
    allergy: 'Allergy Care',
    skin: 'Skin Care',
    eye: 'Eye Care',
    vitamin: 'Vitamins',
  };

  for (const [symptom, catName] of Object.entries(symptomCategories)) {
    if (new RegExp(`\\b${symptom}\\b`, 'i').test(lower)) {
      detectedCategory = catName;
      break;
    }
  }

  // 6. Explicit Web Search Intent
  const isExplicitWebSearch =
    /\b(search (?:the )?(?:web|internet|google|online)|latest news|today's news|live internet)\b/i.test(
      lower
    );

  // 7. General AI Question Intent (math, coding, philosophy, general history, conceptual comparisons)
  const isGeneralKnowledge =
    /\b(difference between|explain (?:the difference|photosynthesis|quantum|gravity|concept|meaning|history|algorithm|code)|what is (?:the difference|photosynthesis|ai|machine learning|sql|nosql|gravity|quantum|a database)|who (?:is|was)|solve|write (?:a )?(?:code|function|essay|story))\b/i.test(
      lower
    ) ||
    (/\b(sql|nosql|python|javascript|react|programming|algorithm)\b/i.test(lower) &&
      !/\b(medicine|product|shop|store|order|cart|patient|drug|prescription)\b/i.test(lower));

  // 8. Extract Search Term (Product / Medicine name)
  let searchText = null;
  if (!isCategoryQuery && !isGeneralKnowledge && !isExplicitWebSearch) {
    // Check specific known brand/medicine names or extract proper entities
    const medicineRegex = /\b(dolo(?:\s*650)?|paracetamol(?:\s*500mg)?|augmentin(?:\s*625)?|azithromycin(?:\s*500mg)?|cetirizine|pantoprazole|pantocid|combiflam|accu-?chek|crocin|calpol|metformin|amoxicillin|limcee)\b/i;
    const matchMed = lower.match(medicineRegex);
    if (matchMed) {
      searchText = matchMed[0].replace(/\b\w/g, (c) => c.toUpperCase());
    } else {
      // General term extractor
      const cleanCueRegex =
        /\b(how many|how much|total count|number of|count of|count|total|quantity of|ethana|evlo|details sollu|details|detail|info|information|sollu|kaatu|kaatunga|kodu|irukka|irukku|enna|vilai enna|vilai|price of|price|cost of|cost|rate of|rate|available in stock|in stock|out of stock|available|availability|is|are|what is the|what is|tell me about|how much is|show me|show|find|search for|about|check|dosage of|dosage|side effects of|uses of|give me|buy|order|all|which|for|medicines?|products?|items?|under \d+ rupees?|below \d+|less than \d+|in|stock)\b/gi;

      let candidateTerm = raw
        .replace(cleanCueRegex, ' ')
        .replace(/[?!,.:;"'()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      candidateTerm = candidateTerm
        .replace(/^(the|a|an|any|all|our|my|some|in|is|are|how|many|much)\s+/i, '')
        .replace(/\s+(medicine|tablet|tablets|capsule|capsules|syrup|product|products|item|items|in|stock)$/i, '')
        .trim();

      if (
        candidateTerm.length >= 2 &&
        !/^(medicine|product|item|all|list|show|count|fever|how|many|much)$/i.test(candidateTerm)
      ) {
        searchText = candidateTerm;
      }

      if (isCountQuery && !matchMed) {
        searchText = null;
      }
    }
  }

  // 9. Determine Target Source Priority
  let routeKind = 'general';
  if (isGeneralKnowledge) {
    routeKind = 'general'; // Priority 5: General AI
  } else if (isExplicitWebSearch) {
    routeKind = 'web'; // Priority 4: Web Search
  } else if (
    isCategoryQuery ||
    searchText ||
    priceMax != null ||
    stockStatus ||
    detectedCategory ||
    isCountQuery ||
    /\b(medicine|product|shop|store|order|delivery|prescription|cart|doctor|pharmacist|all medicines|all products)\b/i.test(
      lower
    )
  ) {
    routeKind = 'data'; // Priority 1: Project Database
  }

  let operation = 'search';
  if (isCategoryQuery) operation = 'category_list';
  else if (isCountQuery) operation = 'count';

  return {
    kind: routeKind,
    is_category_query: isCategoryQuery,
    is_count_query: isCountQuery,
    search_text: searchText,
    category: detectedCategory,
    price_max: priceMax,
    price_min: priceMin,
    stock_status: stockStatus,
    operation,
    language,
    raw_question: raw,
  };
}

module.exports = {
  plan,
  rank,
  tokens,
  words,
  validateResources,
  analyzeQuestionIntent,
};
