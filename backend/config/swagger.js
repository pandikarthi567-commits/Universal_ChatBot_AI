const swaggerUi = require("swagger-ui-express");
const mongoose = require("mongoose");
const Project = require("../models/Project");

function projectLabelsPlugin() {
  return {
    wrapComponents: {
      operation: (Original, system) => function ProjectLabeledOperation(props) {
        const operation = system.React.createElement(Original, props);
        if (props.operation?.get("method") !== "get") return operation;
        const path = props.operation.get("path");
        const label = system.specSelectors.specJson().getIn(["paths", path, "get", "x-project-label"]);
        if (!label) return operation;
        return system.React.createElement(
          system.React.Fragment,
          null,
          system.React.createElement("h4", { className: "swagger-project-label" }, label),
          operation,
        );
      },
    },
  };
}

const swaggerOptions = {
  customSiteTitle: "Project API Workspace",
  customCssUrl: "/docs/theme.css",
  swaggerOptions: {
    url: "/swagger.json",
    layout: "BaseLayout",
    docExpansion: "none",
    filter: true,
    defaultModelsExpandDepth: -1,
    persistAuthorization: false,
    plugins: [projectLabelsPlugin],
  },
};

const authResponses = {
  401: { description: "Missing or invalid credentials" },
  403: { description: "Project access denied" },
  404: { description: "Active project not found" },
  429: { description: "Too many requests" },
};

const createProjectTag = "Create Project or Application";
const allProjectsTag = "All Project APIs";
const projectTag = project => project.name + " (" + project.project_code + ")";

function projectPaths(project, tag) {
  const tags = [tag];
  const label = projectTag(project);
  return {
    get: {
      tags,
      "x-project-label": label,
      operationId: "verifyProjectKey_" + project.project_code,
      summary: "Verify project API key",
      description: "Enter the project's X-API-Key under Authorize. Open Try it out and select Execute to verify access without sending a chat question.",
      responses: {
        200: {
          description: "Project API key verified",
          content: { "application/json": { example: {
            success: true, project_code: project.project_code, project_name: project.name,
          } } },
        },
        ...authResponses,
      },
    },
    post: {
      tags,
      operationId: "testProjectChat_" + project.project_code,
      summary: "Test the project chatbot",
      description: "After authorizing, choose Try it out, enter a question and session ID, then select Execute to see the chatbot response.",
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/ChatRequest" } } },
      },
      responses: {
        200: { description: "Chatbot answer" },
        400: { description: "Invalid question, session ID, or project mismatch" },
        ...authResponses,
      },
    },
  };
}

const registerProject = {
  post: {
    tags: [createProjectTag],
    summary: "Register an application",
    description: "Authorize with a workspace user's Bearer access token. After registration, reload Swagger to see the application's GET and POST endpoints.",
    security: [{ WorkspaceBearer: [] }],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["name", "project_code"],
            properties: {
              name: { type: "string", example: "Catalog" },
              project_code: { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$", example: "CATALOG" },
              description: { type: "string", example: "Product catalog application" },
              base_url: { type: "string", format: "uri", example: "http://localhost:3000" },
            },
          },
        },
      },
    },
    responses: {
      201: { description: "Application registered" },
      400: { description: "Invalid application details" },
      401: { description: "Missing or invalid workspace token" },
      403: { description: "Workspace account required" },
      409: { description: "Project code already exists" },
    },
  },
};

const platformTags = [
  "Health",
  "Authentication",
  "Project Analyzer & Auto-Discovery",
  "Project Knowledge Base",
  "Project Endpoints & Approval",
  "Chat & NLP Execution",
];

const workspaceSecurity = [{ WorkspaceBearer: [] }];
const projectId = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };
const text = { type: "string" };

function jsonBody(properties, required = []) {
  return {
    required: required.length > 0,
    content: { "application/json": { schema: { type: "object", properties, required } } },
  };
}

function platformOperation(tag, summary, options = {}) {
  const { publicRoute = false, status = 200, ...details } = options;
  return {
    tags: [tag],
    summary,
    security: publicRoute ? [] : workspaceSecurity,
    responses: { [status]: { description: summary }, ...(publicRoute ? {} : authResponses) },
    ...details,
  };
}

const [health, authentication, analyzer, knowledge, endpoints, chat] = platformTags;
const analyzerInputs = {
  source_type: { type: "string", enum: ["openapi_spec", "zip_upload", "docs_import", "base_url_probe"] },
  base_url: { type: "string", format: "uri" },
  spec_content: text,
  spec_format: { type: "string", enum: ["json", "yaml"] },
  zip_base64: { type: "string", format: "byte" },
  docs_text: text,
};
const platformPaths = {
  "/health": { get: platformOperation(health, "Check service health", { publicRoute: true }) },
  "/api/auth/login": { post: platformOperation(authentication, "Sign in", {
    publicRoute: true, requestBody: jsonBody({ username: text, password: { type: "string", format: "password" } }, ["username", "password"]),
  }) },
  "/api/auth/signup": { post: platformOperation(authentication, "Create a user account", {
    publicRoute: true, status: 201,
    requestBody: jsonBody({ username: text, email: { type: "string", format: "email" }, password: { type: "string", format: "password" } }, ["username", "email", "password"]),
  }) },
  "/api/auth/refresh": { post: platformOperation(authentication, "Refresh the access token", {
    publicRoute: true, requestBody: jsonBody({ refresh_token: text }, ["refresh_token"]),
  }) },
  "/api/auth/google/config": { get: platformOperation(authentication, "Get Google sign-in configuration", { publicRoute: true }) },
  "/api/auth/google": { post: platformOperation(authentication, "Sign in with Google", {
    publicRoute: true, requestBody: jsonBody({ credential: text }, ["credential"]),
  }) },
  "/api/auth/otp/request": { post: platformOperation(authentication, "Request an email sign-in code", {
    publicRoute: true, requestBody: jsonBody({ email: { type: "string", format: "email" } }, ["email"]),
  }) },
  "/api/auth/otp/verify": { post: platformOperation(authentication, "Verify an email sign-in code", {
    publicRoute: true, requestBody: jsonBody({ email: { type: "string", format: "email" }, code: { type: "string", pattern: "^[0-9]{6}$" } }, ["email", "code"]),
  }) },
  "/api/auth/me": { get: platformOperation(authentication, "Get the signed-in account") },
  "/api/projects/analyze": { post: platformOperation(analyzer, "Analyze project documents or application metadata", {
    description: "Supply project_id for an existing project or name and project_code for a new project. Supply the input matching source_type.",
    requestBody: { ...jsonBody({ ...analyzerInputs, project_id: { type: "integer" }, name: text, project_code: text }), required: true },
  }) },
  "/api/projects/{id}/analysis": { get: platformOperation(analyzer, "Get a project analysis report", { parameters: [projectId] }) },
  "/api/projects/{id}/reanalyze": { post: platformOperation(analyzer, "Reanalyze a project", {
    parameters: [projectId], requestBody: jsonBody(analyzerInputs),
  }) },
  "/api/projects/{id}/knowledge": {
    get: platformOperation(knowledge, "List project knowledge", { parameters: [
      projectId, { name: "category", in: "query", schema: text },
    ] }),
    post: platformOperation(knowledge, "Add a project knowledge item", {
      parameters: [projectId], status: 201,
      requestBody: jsonBody({ title: text, content: text, category: text, keywords: { type: "array", items: text } }, ["title", "content"]),
    }),
  },
  "/api/projects/{id}/endpoints/{endpointId}/approve": { post: platformOperation(endpoints, "Set approval for a discovered endpoint", {
    parameters: [projectId, { ...projectId, name: "endpointId" }],
    requestBody: jsonBody({ is_approved: { type: "boolean" } }, ["is_approved"]),
  }) },
  "/api/chat/ask": { post: platformOperation(chat, "Ask the chatbot", {
    security: [{ WorkspaceBearer: [] }, { ProjectKey: [] }],
    requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/ChatRequest" } } } },
  }) },
  "/api/chat/analyze": { post: platformOperation(chat, "Inspect the chatbot's NLP analysis", {
    requestBody: jsonBody({ question: text, project_id: { type: "integer" }, project_code: text }, ["question"]),
  }) },
  "/api/chat/history": { get: platformOperation(chat, "Get chat history as a super administrator") },
};

async function getDynamicSwaggerSpec(projectCode) {
  if (mongoose.connection.readyState !== 1) {
    const error = new Error("Project database unavailable");
    error.status = 503;
    throw error;
  }
  const filter = { ...require("../services/projectAccess").usableProjects };
  if (projectCode) filter.project_code = projectCode.trim().toUpperCase();
  const projects = await Project.find(filter, { name: 1, project_code: 1, _id: 0 })
    .sort({ name: 1, project_code: 1 }).lean();
  if (projectCode && !projects.length) return null;
  const savedProjectPaths = Object.fromEntries(projects.map(project => [
    "/api/chat/" + encodeURIComponent(project.project_code),
    projectPaths(project, projectCode ? projectTag(project) : allProjectsTag),
  ]));
  const paths = projectCode ? savedProjectPaths : {
    ...platformPaths,
    "/api/projects/register": registerProject,
    ...savedProjectPaths,
  };
  const tags = projectCode ? [{ name: projectTag(projects[0]) }] : [
    ...[...platformTags, createProjectTag].map(name => ({ name })),
    ...(projects.length ? [{
      name: allProjectsTag,
      description: "Use Authorize to enter the API key for the project you want to test.",
    }] : []),
  ];

  return {
    openapi: "3.0.3",
    info: {
      title: projectCode ? projects[0].name + " Chatbot API" : "Project API Workspace",
      version: "2.0.0",
      description: projects.length
        ? "Choose Authorize and enter the selected project's API key. Run GET to verify access, then POST to ask a question."
        : "No active projects are available. Use Create Project or Application below, then reload this page.",
    },
    servers: [{ url: "/" }],
    security: [{ ProjectKey: [] }],
    components: {
      securitySchemes: {
        ProjectKey: { type: "apiKey", in: "header", name: "X-API-Key" },
        ...(!projectCode && {
          WorkspaceBearer: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Workspace user access token" },
        }),
      },
      schemas: {
        ChatRequest: {
          type: "object",
          required: ["session_id", "question"],
          properties: {
            session_id: { type: "string", minLength: 1, maxLength: 128, example: "swagger-test" },
            mode: { type: "string", enum: ["text", "image"], default: "text" },
            question: { type: "string", minLength: 1, maxLength: 2000, example: "What information is available in this project?" },
            project_code: { type: "string", description: "Optional project selection. It must match the project in the URL when present." },
          },
        },
      },
    },
    tags,
    paths,
  };
}

module.exports = { swaggerUi, swaggerOptions, getDynamicSwaggerSpec };
