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

test('RAG ignores question filler and rejects a weak single-word overlap', () => {
  const docs = [
    { source: 'unrelated', content: 'You can request a parking pass from reception.' },
    { source: 'weak', content: 'Your payroll statement is issued monthly.' },
    { source: 'policy', title: 'Payroll account recovery', content: 'Use the reset link to regain access.' },
  ];
  const matches = retrievePassages('How can I reset my payroll account?', docs);
  assert.deepEqual(matches.map(item => item.source), ['policy']);
  assert.deepEqual(retrievePassages('Can you help?', docs), []);
});

test('RAG ranks the requested phrase ahead of the same words in reverse order', () => {
  const documents = [
    { source: 'reverse', content: 'Policy refund requirements' },
    { source: 'exact', content: 'Refund policy requirements' },
  ];
  assert.equal(retrievePassages('Refund policy', documents)[0].source, 'exact');
});
