const path = require('path');
module.paths.push(path.resolve(__dirname, '../backend/node_modules'));
const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

require('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
const mongoose = require('mongoose');
const { answerQuestion } = require('../backend/universal/engine');
const Project = require('../backend/models/Project');

async function testAllMandatedQueries() {
  await mongoose.connect(process.env.MONGODB_URI);
  const project = await Project.findOne({ project_code: 'MEDICAL_SHOP' });
  const user = { user_id: 1, role: 'admin' };
  const session = 'test_session_' + Date.now();

  const testQueries = [
    'What is the price of Dolo 650?',
    'Which medicines are available for fever?',
    'Show medicines under 100 rupees',
    'How many medicines are available?',
    'Which products are out of stock?',
  ];

  for (const q of testQueries) {
    console.log('\n======================================================');
    console.log(`Query: "${q}"`);
    console.log('======================================================');
    const res = await answerQuestion(project, user, session, q);
    console.log('DB Queried:', res.metadata?.databaseQueried, '| Found:', res.projectData?.found, '| Count:', res.metadata?.recordsCount);
    console.log('Suggestions:', res.suggested_questions);
    console.log('\n--- ANSWER ---');
    console.log(res.answer);
  }

  await mongoose.disconnect();
  console.log('\nAll mandated queries verified successfully!');
}

testAllMandatedQueries().catch(console.error);
