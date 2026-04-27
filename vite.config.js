import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const PROXY_PORT = process.env.PROXY_PORT || 5174;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/proxy": `http://localhost:${PROXY_PORT}`,
      "/health": `http://localhost:${PROXY_PORT}`,
    },
  },
});
