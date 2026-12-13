import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development (npm run dev) Vite forwards API calls to the services running on
// localhost. In Docker, nginx does the same job (see nginx.conf).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api/journeys": "http://localhost:8002",
      "/graphql": "http://localhost:4000",
    },
  },
});
