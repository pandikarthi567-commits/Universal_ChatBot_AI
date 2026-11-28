const swaggerUi = require("swagger-ui-express");

const swaggerOptions = {
  customCss: `
    .swagger-ui .topbar { background-color: #17191C; border-bottom: 2px solid #FF4832; }
    .swagger-ui .topbar .download-url-wrapper { display: none; }
    .swagger-ui { background-color: #0F1115; color: #FFFFFF; font-family: system-ui, sans-serif; }
    .swagger-ui .info .title { color: #FFFFFF; }
    .swagger-ui .scheme-container { background: #17191C; border-bottom: 1px solid #2A2E35; }
    .swagger-ui .btn.authorize { color: #FFFFFF; border-color: #10B981; background: #10B981; border-radius: 8px; font-weight: 600; }
    .swagger-ui .btn.authorize svg { fill: #FFFFFF; }
    .swagger-ui .opblock.opblock-post { border-color: #49cc90; background: rgba(73, 204, 144, 0.08); }
    .swagger-ui .opblock.opblock-get { border-color: #61affe; background: rgba(97, 175, 254, 0.08); }
    .swagger-ui .opblock .opblock-summary-operation-id, .swagger-ui .opblock .opblock-summary-path, .swagger-ui .opblock .opblock-summary-path__deprecated { color: #FFFFFF; }
    .swagger-ui .opblock-tag { color: #FFFFFF; border-bottom: 1px solid #2A2E35; }
    body { background-color: #0F1115 !important; }
  `,
  customSiteTitle: "Universal Chatbot API - Swagger UI",
};

/**
 * Dynamically queries MongoDB Atlas for registered Projects & Endpoints
 * and attaches them to the OpenAPI spec so all created applications
 * are immediately visible and testable in Swagger UI!
 */
function projectSwaggerSpec(projects = []) {
  return {
    openapi:"3.0.3",
    info:{
      title:"Approved Application APIs",version:"1.0.0",
      description:projects.length ? "Project chat endpoints for approved, active applications." : "Project APIs appear here after a Super Admin approves and activates an application.",
    },
    servers:[{url:"/"}],
    components:{securitySchemes:{Bearer:{type:"http",scheme:"bearer",bearerFormat:"JWT"}}},
    tags:projects.map(project=>({name:project.project_code,description:project.name})),
    paths:Object.fromEntries(projects.map(project=>[
      `/api/chat/${project.project_code.toLowerCase()}`,
      {post:{
        tags:[project.project_code],summary:`Ask ${project.name}`,security:[{Bearer:[]}],
        requestBody:{required:true,content:{"application/json":{schema:{type:"object",required:["session_id","question"],properties:{
          session_id:{type:"string",maxLength:128},question:{type:"string",maxLength:2000}
        }},example:{session_id:"swagger-session",question:"What can this application help me with?"}}}},
        responses:{200:{description:"Project answer"},401:{description:"Authentication required"},403:{description:"Project access denied"},404:{description:"Application unavailable"}},
      }}
    ]))
  };
}

async function getDynamicSwaggerSpec(filterProjectCode = null) {
  const mongoose=require("mongoose");
  if (mongoose.connection.readyState!==1) return projectSwaggerSpec();
  const query={is_active:true,approval_status:{$ne:"pending"}};
  if (filterProjectCode) query.project_code=filterProjectCode.trim().toUpperCase();
  const projects=await require("../models/Project").find(query).select("name project_code -_id").sort({name:1}).lean();
  return projectSwaggerSpec(projects);
}

module.exports = { swaggerUi, swaggerOptions, getDynamicSwaggerSpec, projectSwaggerSpec };
