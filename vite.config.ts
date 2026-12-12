import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Social previews need absolute image URLs. Netlify sets URL (production) and
 * DEPLOY_PRIME_URL (previews) during builds, so we rewrite /og.png when one is present.
 */
function absoluteSocialImage(): Plugin {
  return {
    name: "absolute-social-image",
    transformIndexHtml(html) {
      const base = (process.env.CONTEXT === "production" ? process.env.URL : process.env.DEPLOY_PRIME_URL) ?? process.env.URL;
      if (!base) return html;
      const origin = base.replace(/\/+$/, "");
      return html
        .replace('content="/og.png"', `content="${origin}/og.png"`)
        .replace("<!--og:url-->", `<meta property="og:url" content="${origin}/" />`);
    },
  };
}

export default defineConfig({
  plugins: [react(), absoluteSocialImage()],
  server: { port: 5173, strictPort: true },
  build: { sourcemap: false, target: "es2022" },
});
