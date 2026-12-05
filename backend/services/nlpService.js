const axios = require("axios");

const PYTHON_NLP_URL = (process.env.PYTHON_NLP_URL?.trim() || "http://127.0.0.1:8001")
  .replace(/\/+$/, "");
const serviceToken = process.env.PYTHON_NLP_TOKEN;
const localRequest = {
  proxy: false,
  maxRedirects: 0,
  ...(serviceToken && { headers: { "X-NLP-Service-Token": serviceToken } }),
};

async function getNlpHealth() {
  const configuredTimeout = Number(process.env.NLP_DIAGNOSTICS_TIMEOUT_MS);
  const timeout = Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 65000;
  const options = { ...localRequest, timeout };
  const [health, inference] = await Promise.allSettled([
    axios.get(`${PYTHON_NLP_URL}/health`, options),
    axios.post(`${PYTHON_NLP_URL}/api/nlp/process`, { question: "Show available products" }, options),
  ]);
  const reachable = health.status === "fulfilled" && health.value.data?.status === "ok";
  const ready = inference.status === "fulfilled" && Array.isArray(inference.value.data?.tokens);
  const status = inference.status === "rejected" ? inference.reason?.response?.status : null;
  return {
    reachable, ready,
    nltk: reachable ? health.value.data.nltk_version ?? null : null,
    issue: ready ? null : [401, 403].includes(status) ? "authentication" : reachable ? "processing" : "unreachable",
  };
}

/**
 * Call Python NLP microservice for text preprocessing, NLTK tokenization,
 * entity extraction, and intent matching.
 * If Python NLP microservice is unavailable or offline, executes a controlled
 * semantic AI fallback using the configured AI Provider Manager.
 */
async function processQuestionWithNLP({
  question, projectCode = null, candidates = [], extraStatuses = [], semanticFallback = true,
  useResourceModel = false,
}) {
  try {
    const response = await axios.post(
      `${PYTHON_NLP_URL}/api/nlp/process`,
      {
        question,
        project_code: projectCode,
        candidates,
        extra_statuses: extraStatuses,
        use_resource_model: useResourceModel,
      },
      { ...localRequest, timeout: Number(process.env.NLP_TIMEOUT_MS || 8000) }
    );
    return response.data;
  } catch (err) {
    // Fast local NLP extraction (0ms latency, eliminates duplicate LLM roundtrips)
    const tokens = (question.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter(Boolean);
    const hasTamil = /[\u0B80-\u0BFF]/.test(question);
    const hasTanglish = /\b(enna|epdi|irukku|iruku|romba|nalla|kudukka|venum|vanga|panna|podu|sollu|theriyuma|kaatu|kodu)\b/i.test(question);
    const language_hint = hasTamil ? "ta" : hasTanglish ? "tanglish" : "en";

    // Fast local keyword match across candidates
    let detected = null;
    let confidence = 0.0;
    let matchedCand = null;

    if (Array.isArray(candidates) && candidates.length > 0) {
      for (const cand of candidates) {
        const kws = (cand.keywords || []).map((k) => String(k).toLowerCase());
        if (kws.some((k) => question.toLowerCase().includes(k) || tokens.includes(k))) {
          detected = cand.intent_name;
          confidence = 0.85;
          matchedCand = cand;
          break;
        }
      }
    }

    // If intent already resolved or candidates are empty, return immediately in 0ms
    if (detected || !semanticFallback || !candidates || candidates.length === 0) {
      return {
        original_question: question,
        normalized_text: question.toLowerCase().trim(),
        tokens,
        filtered_tokens: tokens,
        lemmas: tokens,
        pos_tags: [],
        keywords: tokens,
        topic_keywords: tokens,
        noun_phrases: [],
        entities: {},
        detected_intent: detected,
        confidence,
        endpoint_id: matchedCand?.endpoint_id || null,
        all_scores: detected ? { [detected]: confidence } : {},
        language_hint,
        fallback_mode: "FAST_LOCAL_NLP",
      };
    }

    // Controlled AI-based Semantic Fallback for complex queries when candidates exist
    try {
      const { generate } = require("./aiProviderManager");
      const candidateNames = (candidates || []).map((c) => c.intent_name);
      const prompt = `You are a semantic NLP analyzer. Extract linguistic features and intent for a chatbot query.
Query: "${question}"
Candidate intents: ${JSON.stringify(candidateNames)}

Output ONLY a JSON object with this exact structure:
{
  "language_hint": "en" | "ta" | "tanglish" | string,
  "keywords": ["keyword1", "keyword2"],
  "entities": { "entity_name": "value" },
  "detected_intent": "matched_intent_name_from_candidates" or null,
  "confidence": 0.0 to 1.0
}`;

      const aiResponse = await generate(
        [
          { role: "system", content: "You are a deterministic NLP classifier. Output ONLY valid JSON." },
          { role: "user", content: prompt },
        ],
        { json: true, timeout: 4000 }
      );

      const parsed = JSON.parse(aiResponse.text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      const aiDetected = parsed.detected_intent && candidateNames.includes(parsed.detected_intent) ? parsed.detected_intent : null;
      const aiMatchedCand = candidates.find((c) => c.intent_name === aiDetected);

      return {
        original_question: question,
        normalized_text: question.toLowerCase().trim(),
        tokens,
        filtered_tokens: tokens,
        lemmas: tokens,
        pos_tags: [],
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords : tokens,
        topic_keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
        noun_phrases: [],
        entities: (parsed.entities && typeof parsed.entities === "object") ? parsed.entities : {},
        detected_intent: aiDetected,
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : (aiDetected ? 0.8 : 0.0),
        endpoint_id: aiMatchedCand?.endpoint_id || null,
        all_scores: aiDetected ? { [aiDetected]: parsed.confidence || 0.8 } : {},
        language_hint: parsed.language_hint || language_hint,
        fallback_mode: "AI_SEMANTIC_ANALYSIS",
      };
    } catch (aiErr) {
      return {
        original_question: question,
        normalized_text: question.toLowerCase(),
        tokens,
        filtered_tokens: tokens,
        lemmas: tokens,
        pos_tags: [],
        keywords: tokens,
        topic_keywords: [],
        noun_phrases: [],
        entities: {},
        detected_intent: null,
        confidence: 0,
        fallback_mode: "FAST_LOCAL_NLP",
        endpoint_id: null,
        all_scores: {},
        language_hint,
      };
    }
  }
}

/**
 * Clean resume/job description text using Python NLP
 */
async function cleanResumeWithNLP(text) {
  try {
    const response = await axios.post(`${PYTHON_NLP_URL}/api/nlp/resume/clean`, { text }, { ...localRequest, timeout: 8000 });
    return response.data;
  } catch (err) {
    return {
      status: "fallback",
      cleaned_text: text.replace(/\s+/g, " ").trim(),
      error: err.message,
    };
  }
}

/**
 * Extract structured resume entities (skills, education, experience, contact)
 */
async function extractResumeWithNLP(resume_text) {
  try {
    const response = await axios.post(`${PYTHON_NLP_URL}/api/nlp/resume/extract`, { resume_text }, { ...localRequest, timeout: 8000 });
    return response.data;
  } catch (err) {
    return {
      status: "error",
      error: err.message,
    };
  }
}

/**
 * Perform automated resume screening and job description matching
 */
async function analyzeResumeWithNLP(payload) {
  try {
    const response = await axios.post(`${PYTHON_NLP_URL}/api/nlp/resume/analyze`, payload, { ...localRequest, timeout: 8000 });
    return response.data;
  } catch (err) {
    return {
      status: "error",
      error: err.message,
    };
  }
}

module.exports = {
  PYTHON_NLP_URL,
  getNlpHealth,
  localRequest,
  processQuestionWithNLP,
  cleanResumeWithNLP,
  extractResumeWithNLP,
  analyzeResumeWithNLP,
};
