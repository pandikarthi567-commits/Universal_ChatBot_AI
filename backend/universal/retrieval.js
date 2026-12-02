'use strict';

const { tokens, words } = require('./planner');
const filler = new Set('who when where why which does do can could would should you your we they it i my us sollu sollunga kaatu kaatunga enna'.split(' '));

function retrievalQuery(question, nlp) {
  const extra = [nlp.lemmas, nlp.topic_keywords].flatMap(value =>
    Array.isArray(value) ? value.filter(term => typeof term === 'string').slice(0, 32) : []
  );
  return [question, ...extra].join(' ');
}

// BM25 scores passage terms with frequency saturation and length normalization.
function retrievePassages(query, documents, limit = 5, originalQuestion = query) {
  const terms = [...tokens(query)].filter(term => !filler.has(term));
  if (!terms.length) return [];
  const originalTerms = new Set([...tokens(originalQuestion)].filter(term => !filler.has(term)));
  const questionWords = words(originalQuestion);
  const phrases = questionWords.slice(1).flatMap((word, index) => {
    const pair = questionWords[index] + ' ' + word;
    return [...tokens(pair)].filter(term => !filler.has(term)).length === 2 ? [' ' + pair + ' '] : [];
  });
  const passages = [];
  const seen = new Set();
  const frequencies = new Map();
  for (const doc of documents) {
    const title = tokens(doc.title);
    const paragraphs = String(doc.content || '').trim().split(/\n\s*\n/u);
    for (const paragraph of paragraphs) {
      const words = paragraph.match(/\S+/gu) || [];
      for (let start = 0; start < words.length; start += 100) {
        const content = words.slice(start, start + 120).join(' ');
        if (!seen.has(content)) {
          seen.add(content);
          const counts = new Map();
          for (const word of words.slice(start, start + 120)) {
            for (const term of tokens(word)) counts.set(term, (counts.get(term) || 0) + 1);
          }
          const matches = terms.filter(term => counts.has(term) || title.has(term));
          for (const term of matches) frequencies.set(term, (frequencies.get(term) || 0) + 1);
          passages.push({
            content, source: doc.source, title: doc.title, matches, counts, titleTerms: title,
            length: Math.min(120, words.length - start),
          });
        }
        if (start + 120 >= words.length) break;
      }
    }
  }
  if (!passages.length) return [];
  const averageLength = passages.reduce((sum, item) => sum + item.length, 0) / passages.length;
  const minimumMatches = Math.min(3, Math.ceil(terms.length / 2));
  return passages.filter(item => item.matches.length >= minimumMatches).map(item => {
    const lengthFactor = 1.2 * (0.25 + 0.75 * item.length / averageLength);
    const lexicalScore = item.matches.reduce((sum, term) => {
      const frequency = item.counts.get(term) || 0;
      const documentFrequency = frequencies.get(term);
      const idf = Math.log1p((passages.length - documentFrequency + 0.5) / (documentFrequency + 0.5));
      const body = frequency * 2.2 / (frequency + lengthFactor);
      return sum + idf * (body + (item.titleTerms.has(term) ? 0.6 : 0)) * (originalTerms.has(term) ? 1 : 0.65);
    }, 0);
    const passage = ' ' + words(item.content).join(' ') + ' ';
    const score = lexicalScore * (1 + 0.15 * Math.min(3, phrases.filter(phrase => passage.includes(phrase)).length));
    return { content: item.content, title: item.title, source: item.source, score };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

module.exports = { retrievalQuery, retrievePassages };
