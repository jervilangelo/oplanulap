import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Served from https://jervilangelo.github.io/oplanulap/
export default defineConfig({
  base: "/oplanulap/",
  plugins: [react(), tailwindcss()],
});
