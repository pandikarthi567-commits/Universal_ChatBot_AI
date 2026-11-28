const assert = require("node:assert/strict");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../backend/.env") });
const connectDB = require("../backend/config/db");
const mongoose = require("mongoose");
const { answerQuestion } = require("../backend/universal/engine");
const { getProviderHealth, getProviderPriority } = require("../backend/services/aiProviderManager");

async function runLiveTests() {
  console.log("\n=======================================================");
  console.log("  Testing Universal AI Provider & Fallback Engine");
  console.log("=======================================================\n");

  // Connect DB
  try {
    await connectDB();
  } catch (e) {
    console.log("MongoDB connection skipped in test:", e.message);
  }

  const health = await getProviderHealth();
  console.log("Provider Priority:", getProviderPriority());
  console.log("Primary Provider:", health.primary_provider);
  console.log("Local model:", health.providers.local);

  const dummyProject = {
    id: 99,
    name: "Universal Enterprise Cloud",
    project_code: "CLOUD_APP",
    base_url: "http://localhost:8000",
    metadata: {
      universal: {
        resources: [
          {
            name: "users",
            source: "api",
            endpoint_id: 1,
            fields: ["id", "username", "status", "role"],
            filters: ["status", "role"],
            aliases: ["members", "accounts"],
            field_types: { status: "string", role: "string" },
          },
        ],
      },
    },
  };

  const dummyUser = { user_id: 999, role: "admin" };
  const sessionId = "test-session-" + Date.now();

  // Test 1: General Knowledge Question
  console.log("\nTest 1: General Knowledge Question...");
  const generalRes = await answerQuestion(
    dummyProject,
    dummyUser,
    sessionId,
    "What is the difference between an API and a webhook? Explain in 2 bullet points."
  );
  console.log("Provider used:", generalRes.provider, "| Model:", generalRes.model);
  console.log("Response Type:", generalRes.response_type);
  console.log("Answer snippet:\n", generalRes.answer.slice(0, 200) + "...\n");
  assert.equal(generalRes.success, true);
  assert.ok(generalRes.answer.length > 20);

  // Test 2: Multilingual Tamil Question
  console.log("\nTest 2: Multilingual Question (Tamil)...");
  const tamilRes = await answerQuestion(
    dummyProject,
    dummyUser,
    sessionId,
    "வணக்கம்! நீங்கள் யார்?"
  );
  console.log("Provider used:", tamilRes.provider, "| Model:", tamilRes.model);
  console.log("Answer snippet:\n", tamilRes.answer.slice(0, 200) + "...\n");
  assert.equal(tamilRes.success, true);
  assert.ok(tamilRes.answer.length > 10);

  // Test 3: Follow-up conversational turn
  console.log("\nTest 3: Follow-up Question with Conversation Context...");
  const followUpRes = await answerQuestion(
    dummyProject,
    dummyUser,
    sessionId,
    "Can you summarize that in one sentence?"
  );
  console.log("Provider used:", followUpRes.provider, "| Model:", followUpRes.model);
  console.log("Answer snippet:\n", followUpRes.answer.slice(0, 200) + "...\n");
  assert.equal(followUpRes.success, true);

  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }

  console.log("\n=======================================================");
  console.log("  All Universal AI Engine Tests Passed Successfully!");
  console.log("=======================================================\n");
}

runLiveTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
