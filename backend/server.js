const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });
for (const key of ["JWT_SECRET","JWT_REFRESH_SECRET","ENCRYPTION_KEY"]) { 
  const val = process.env[key] || "";
  if (val.trim().length < 32) {
    throw new Error(`Set a strong ${key} (at least 32 characters in backend/.env, currently length is ${val.trim().length})`);
  }
}
if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) throw new Error("JWT secrets must differ");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const connectDB = require("./config/db");
const mongoose = require("mongoose");
const { swaggerUi, swaggerOptions, getDynamicSwaggerSpec } = require("./config/swagger");
const { router: authRouter, ensureSuperAdmin } = require("./routes/auth");
const { JWT_SECRET } = require("./middleware/auth");
const projectsRouter = require("./routes/projects");
const endpointsRouter = require("./routes/endpoints");
const intentsRouter = require("./routes/intents");
const chatRouter = require("./routes/chat");
const nlpRouter = require("./routes/nlp");
const ChatMessage = require("./models/ChatMessage");
const Intent = require("./models/Intent");
const { getNextSequence } = require("./models/Counter");
const { processQuestionWithNLP } = require("./services/nlpService");
const universal = require("./universal/routes");
const { PYTHON_NLP_URL, localRequest } = require("./services/nlpService");

// Process-level unhandled rejection & exception handlers to prevent abrupt process termination
process.on("unhandledRejection", (reason, promise) => {
  console.error("⚠️ Unhandled Rejection at:", promise, "reason:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("⚠️ Uncaught Exception thrown:", err);
});

const app = express();
const PORT = process.env.PORT || 8000;
const HOST = process.env.HOST || "0.0.0.0";

// Connect to MongoDB Atlas
connectDB().then(() => {
  ensureSuperAdmin();
});

// Middleware & Dynamic CORS configuration
const allowedOriginsList = (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const corsOptions = {
  origin: function (origin, callback) {
    // Allow non-browser requests (Postman, curl, native apps)
    if (!origin) return callback(null, true);

    const originLower = origin.toLowerCase();

    // Check explicit whitelist or wildcard
    if (allowedOriginsList.includes("*") || allowedOriginsList.includes(originLower)) {
      return callback(null, true);
    }

    // Allow any localhost / 127.0.0.1 port in local development
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(originLower)) {
      return callback(null, true);
    }

    // Origin not allowed
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Authorization",
    "Content-Type",
    "X-API-Key",
    "api-key",
    "X-Requested-With",
    "Accept",
    "Origin",
    "Access-Control-Request-Method",
    "Access-Control-Request-Headers",
  ],
  exposedHeaders: ["Content-Disposition"],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Health check endpoints
app.get(["/health", "/api/health"], (req, res) => {
  res.json({
    status: "ok",
    app: "Universal Chatbot Node.js Backend",
    database: "MongoDB Atlas",
    database_ready: mongoose.connection.readyState === 1,
    swagger_ui: `http://localhost:${PORT}/docs`,
    nlp_service: PYTHON_NLP_URL,
  });
});

async function sendProjectSpec(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const spec = await getDynamicSwaggerSpec(req.params.code);
    if (!spec) return res.status(404).json({ detail: "Active project specification not available" });
    res.json(spec);
  } catch {
    res.status(503).json({ detail: "Project specification unavailable" });
  }
}

app.get("/swagger.json", sendProjectSpec);
app.get("/swagger/project/:code.json", sendProjectSpec);

app.get("/docs/theme.css", (req, res) => res.sendFile(path.join(__dirname, "config", "swagger-theme.css")));
app.use("/docs", swaggerUi.serveFiles(null, swaggerOptions));
app.get("/docs", swaggerUi.setup(null, swaggerOptions));
app.use("/swagger", (req, res) => res.redirect("/docs"));

// Routes
app.use("/api/auth", authRouter);
app.use("/api/projects", projectsRouter);
app.use("/api/projects/:projectId/endpoints", endpointsRouter);
app.use("/api/projects/:projectId/intents", intentsRouter);
app.use("/api/chat", chatRouter);
app.use("/api", universal.router);

app.use("/api/nlp", nlpRouter);

// Admin Profile Endpoints (Proxy to Python NLP Microservice)
const axios = require("axios");
const { authenticateToken, requireAdmin } = require("./middleware/auth");

app.get("/admin/profile/:project", authenticateToken, requireAdmin, async (req, res) => {
  try {
    const response = await axios.get(`${PYTHON_NLP_URL}/admin/profile/${encodeURIComponent(req.params.project)}`, localRequest);
    res.json(response.data);
  } catch (err) {
    res.status(err.response?.status || 500).json(err.response?.data || { detail: err.message });
  }
});

app.put("/admin/profile/:project", authenticateToken, requireAdmin, async (req, res) => {
  try {
    const response = await axios.put(`${PYTHON_NLP_URL}/admin/profile/${encodeURIComponent(req.params.project)}`, req.body, localRequest);
    res.json(response.data);
  } catch (err) {
    res.status(err.response?.status || 500).json(err.response?.data || { detail: err.message });
  }
});

// Serve the built app from the same origin as the API. Vite still handles development.
const frontendDist = path.resolve(__dirname, "../frontend/dist");
app.use(express.static(frontendDist, { redirect: false }));

// Legacy unrestricted project proxy removed. Use /api/chat/:projectCode.
// Global Error Handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ detail: 'Invalid JSON format in request body' });
  }
  console.error('Server Error:', err);
  res.status(err.status || 500).json({ detail: "Internal Server Error" });
});

// Start Server
app.listen(PORT, HOST, () => {
  console.log("==============================================================");
  console.log(`  Universal Chatbot API - Node.js Backend`);
  console.log(`  Port        : http://localhost:${PORT}`);
  console.log(`  Swagger UI  : http://localhost:${PORT}/docs`);
  console.log(`  Health Check: http://localhost:${PORT}/health`);
  console.log(`  Database    : MongoDB Atlas`);
  console.log(`  Python NLP  : ${PYTHON_NLP_URL}`);
  console.log("==============================================================");
});

