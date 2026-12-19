import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
export default defineConfig({
  plugins: [
    tailwind(),
    {
      name: "offline",
      closeBundle() {
        if (process.argv.includes("build"))
          writeFileSync(
            "dist/sw.js",
            readFileSync("worker.js", "utf8")
              .replace(
                "ASSET_LIST",
                JSON.stringify([
                  "/",
                  "/icon.png",
                  "/small.png",
                  "/maskable.png",
                  "/offline.html",
                  "/manifest.webmanifest",
                  ...readdirSync("dist/assets").map((x) => "/assets/" + x),
                ]),
              )
              .replace("VERSION", String(Date.now())),
          );
      },
    },
  ],
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
});
