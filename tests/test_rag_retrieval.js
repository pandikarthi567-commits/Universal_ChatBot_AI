const { test } = require('node:test');
const assert = require('node:assert/strict');
const { retrievalQuery, retrievePassages } = require('../backend/universal/retrieval');

test('NLP lemmas retrieve a matching passage beyond the start of a long document', () => {
  const query = retrievalQuery('Who went?', { lemmas: ['go'] });
  const documents = [
    { source: 'handbook', content: 'Introduction '.repeat(160) + 'Visitors go upstairs.' },
    { source: 'duplicate', content: 'Unrelated material' },
  ];
  const matches = retrievePassages(query, documents);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].source, 'handbook');
  assert.match(matches[0].content, /Visitors go upstairs/);
  assert.deepEqual(retrievePassages('xyzzy', documents), []);
});
