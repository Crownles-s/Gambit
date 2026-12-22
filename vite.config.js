import { roomHandler } from "./server/rooms.js";
import { defineConfig } from "vite";
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "gambit-rooms",
      configureServer(server) {
        server.middlewares.use(roomHandler());
      },
      configurePreviewServer(server) {
        server.middlewares.use(roomHandler());
      },
    },
  ],
  worker: { format: "iife" },
  server: { headers },
  preview: { headers },
});
