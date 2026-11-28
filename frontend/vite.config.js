import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/docs": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/swagger.json": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/swagger/project": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on("error", (err, req, res) => {
            // Gracefully handle backend downtime/restarts without spewing unhandled proxy crashes
            if (res && !res.headersSent && typeof res.writeHead === "function") {
              res.writeHead(502, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  detail: "Backend API (http://127.0.0.1:8000) is unreachable or restarting. Please ensure the backend is running.",
                  code: err.code || "ECONNRESET",
                })
              );
            }
          });
        },
      },
      "/health": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
        secure: false,
        configure: (proxy) => {
          proxy.on("error", (err, req, res) => {
            if (res && !res.headersSent && typeof res.writeHead === "function") {
              res.writeHead(502, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ status: "unavailable", detail: err.message }));
            }
          });
        },
      },
    },
  },
});

