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

async function testLiveEngine() {
  await mongoose.connect(process.env.MONGODB_URI);
  const project = await Project.findOne({ project_code: 'MEDICAL_SHOP' });
  const user = { user_id: 1, role: 'admin' };
  const session = 'test_session_' + Date.now();

  console.log('Project:', project.name, '| Code:', project.project_code, '| DB Enabled:', project.db_access_enabled);

  // Test 1: Dolo 650 details sollu
  console.log('\n======================================================');
  console.log('Test 1: "Dolo 650 details sollu"');
  console.log('======================================================\n');
  const res1 = await answerQuestion(project, user, session, 'Dolo 650 details sollu');
  console.log('Success:', res1.success);
  console.log('Provider:', res1.provider, '| Model:', res1.model);
  console.log('Database Queried:', res1.metadata?.databaseQueried, '| Records Count:', res1.metadata?.recordsCount);
  console.log('Project Data Found:', res1.projectData?.found);
  console.log('External Information Available:', res1.externalInformation?.available);
  console.log('\n--- ANSWER START ---');
  console.log(res1.answer);
  console.log('--- ANSWER END ---\n');

  // Test 2: What categories are available?
  console.log('\n======================================================');
  console.log('Test 2: "What categories are available?"');
  console.log('======================================================\n');
  const res2 = await answerQuestion(project, user, session, 'What categories are available?');
  console.log('Success:', res2.success);
  console.log('Database Queried:', res2.metadata?.databaseQueried, '| Records Count:', res2.metadata?.recordsCount);
  console.log('Project Data Found:', res2.projectData?.found);
  console.log('\n--- ANSWER START ---');
  console.log(res2.answer);
  console.log('--- ANSWER END ---\n');

  // Test 3: Pure General Knowledge Question
  console.log('\n======================================================');
  console.log('Test 3: "Explain the difference between SQL and NoSQL"');
  console.log('======================================================\n');
  const res3 = await answerQuestion(project, user, session, 'Explain the difference between SQL and NoSQL in 2 short bullet points.');
  console.log('Success:', res3.success);
  console.log('Database Queried:', res3.metadata?.databaseQueried);
  console.log('Project Data Found:', res3.projectData?.found);
  console.log('\n--- ANSWER START ---');
  console.log(res3.answer);
  console.log('--- ANSWER END ---\n');

  await mongoose.disconnect();
  console.log('All tests completed successfully!');
}

testLiveEngine().catch(console.error);
