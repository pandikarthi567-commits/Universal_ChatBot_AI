import { createLogger, defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendHost = "127.0.0.1";
const backendPort = 8000;
const isBackendOffline = error =>
  error?.code === "ECONNREFUSED" && error.address === backendHost && error.port === backendPort;

const logger = createLogger();
const logError = logger.error.bind(logger);
logger.error = (message, options) => {
  if (message.includes("http proxy error:") && isBackendOffline(options?.error)) return;
  logError(message, options);
};

const backendProxy = {
  target: `http://${backendHost}:${backendPort}`,
  changeOrigin: true,
  configure(proxy) {
    proxy.on("error", (error, _request, response) => {
      if (!response?.writeHead || response.headersSent || response.writableEnded) return;
      const offline = isBackendOffline(error);
      response.writeHead(offline ? 503 : 502, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        status: "unavailable",
        detail: offline ? "The local API is temporarily unavailable." : "The API proxy could not complete this request.",
      }));
    });
  },
};

export default defineConfig({
  customLogger: logger,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(
      ["/docs", "/swagger.json", "/swagger/project", "/api", "/health"].map(path => [path, { ...backendProxy }])
    ),
  },
});
