'use strict';

const { tokens } = require('./planner');

function retrievalQuery(question, nlp) {
  const extra = [nlp.lemmas, nlp.topic_keywords].flatMap(value =>
    Array.isArray(value) ? value.filter(term => typeof term === 'string').slice(0, 32) : []
  );
  return [question, ...extra].join(' ');
}

// Rank passages together so a strong match in a later document can outrank an earlier source.
function retrievePassages(query, documents, limit = 5) {
  const terms = tokens(query);
  const passages = [];
  const seen = new Set();
  const frequencies = new Map();
  for (const doc of documents) {
    const paragraphs = String(doc.content || '').trim().split(/\n\s*\n/u);
    for (const paragraph of paragraphs) {
      const words = paragraph.match(/\S+/gu) || [];
      for (let start = 0; start < words.length; start += 100) {
        const content = words.slice(start, start + 120).join(' ');
        if (!seen.has(content)) {
          seen.add(content);
          const vocabulary = tokens(content);
          const title = tokens(doc.title);
          const matches = [...terms].filter(term => vocabulary.has(term) || title.has(term));
          for (const term of matches) frequencies.set(term, (frequencies.get(term) || 0) + 1);
          passages.push({ content, source: doc.source, title: doc.title, matches, titleTerms: title });
        }
        if (start + 120 >= words.length) break;
      }
    }
  }
  return passages.filter(item => item.matches.length).map(item => {
    const score = item.matches.reduce((sum, term) =>
      sum + (1 + Math.log((passages.length + 1) / (frequencies.get(term) + 1))) *
        (item.titleTerms.has(term) ? 1.25 : 1), 0);
    return { content: item.content, title: item.title, source: item.source, score };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

module.exports = { retrievalQuery, retrievePassages };
