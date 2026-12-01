import { fileURLToPath } from "node:url";
import { defineConfig, type IndexHtmlTransformContext, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const SITE_URL = new URL(process.env.SITE_URL || "https://trangpdf.pages.dev").origin;
const EDITOR_HTML = fileURLToPath(new URL("./app/index.html", import.meta.url));
const EDITOR_ENTRY = fileURLToPath(new URL("./src/editor-entry.tsx", import.meta.url));
const crawlers = {
  "robots.txt": `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`,
  "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url></urlset>`,
};

/** @returns A plugin that exposes the production editor and PDFium URLs for landing-page warm-up. */
function editorWarmup(): Plugin {
  return {
    name: "trangpdf-editor-warmup",
    /** @param html The input document. @param context Vite's build context. @returns The asset metadata for landing. */
    transformIndexHtml(html, { bundle }: IndexHtmlTransformContext) {
      if (!bundle || !html.includes("__SITE_URL__")) return;
      const assets = Object.values(bundle);
      const entry = assets.find((item) => item.type === "chunk" && item.facadeModuleId === EDITOR_ENTRY);
      const wasm = assets.find((item) => item.type === "asset" && item.names.includes("pdfium.wasm"));
      if (!entry || !wasm) return;
      return [
        {
          tag: "meta",
          injectTo: "head",
          attrs: { content: `/${entry.fileName}`, "data-editor-wasm": `/${wasm.fileName}` },
        },
      ];
    },
  };
}

/** @returns Static crawler files and structured data derived from the visible FAQ disclosures. */
function landing(): Plugin {
  return {
    name: "trangpdf-landing",
    /** @param server Development server. @returns Nothing. */
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url || "/", "http://localhost");
        if (/^\/app(?:\/|$)/.test(url.pathname)) req.url = "/app/index.html" + url.search;
        const name = url.pathname.slice(1);
        if (name !== "robots.txt" && name !== "sitemap.xml") return next();
        res.setHeader("Content-Type", name.endsWith(".xml") ? "application/xml" : "text/plain");
        res.end(crawlers[name]);
      });
    },
    /** @returns Nothing. Writes the same crawler files served in development. */
    generateBundle() {
      for (const [fileName, source] of Object.entries(crawlers)) this.emitFile({ type: "asset", fileName, source });
    },
    /** @param html Static page. @returns The page with canonical metadata and matching structured data. */
    transformIndexHtml(html) {
      if (!html.includes("__SITE_URL__")) return html;
      const questions = Array.from(
        html.matchAll(/<summary>([^<]+)<\/summary>\s*<p>([^<]+)<\/p>/g),
        ([, name, text]) => ({
          "@type": "Question",
          name: normalizeFaqText(name),
          acceptedAnswer: { "@type": "Answer", text: normalizeFaqText(text) },
        }),
      );
      const graph = [
        {
          "@type": ["SoftwareApplication", "WebApplication"],
          name: "TrangPDF",
          url: SITE_URL,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web, Windows, macOS, Linux, Android, iOS",
          offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
          featureList: ["Edit PDF text", "Highlight and comment", "Fill forms", "Sign PDFs", "Reorder and merge pages"],
        },
        { "@type": "FAQPage", mainEntity: questions },
      ];
      return {
        html: html.replaceAll("__SITE_URL__", SITE_URL).replace("__YEAR__", String(new Date().getFullYear())),
        tags: [
          {
            tag: "script",
            injectTo: "head",
            attrs: { type: "application/ld+json" },
            children: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }),
          },
        ],
      };
    },
  };
}

/** @param value FAQ source text. @returns Whitespace-normalized text with basic HTML entities decoded. */
function normalizeFaqText(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}

export default defineConfig({
  optimizeDeps: { include: ["@embedpdf/pdfium", "@pdf-editor/core > wawoff2/decompress.js"] },
  worker: { format: "es" },
  build: {
    rolldownOptions: {
      input: {
        landing: fileURLToPath(new URL("./index.html", import.meta.url)),
        editor: EDITOR_HTML,
      },
    },
  },
  plugins: [react(), tailwindcss(), editorWarmup(), landing()],
});
