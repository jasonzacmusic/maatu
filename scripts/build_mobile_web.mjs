import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Builds a static Next.js export into out/ for Capacitor iOS and Android.
// Server-only API routes and proxy middleware stay deployed on Vercel and are
// temporarily stashed during static export, then restored unconditionally.
// No em dashes anywhere.

const root = process.cwd();
const stashDir = path.join(root, ".mobile-build-stash");
const stashedPaths = [
  { src: path.join(root, "app", "api"), dst: path.join(stashDir, "api") },
  { src: path.join(root, "proxy.ts"), dst: path.join(stashDir, "proxy.ts") },
  { src: path.join(root, "app", "sitemap.ts"), dst: path.join(stashDir, "sitemap.ts") },
  { src: path.join(root, "app", "robots.ts"), dst: path.join(stashDir, "robots.ts") },
  { src: path.join(root, "app", "llms.txt"), dst: path.join(stashDir, "llms.txt") },
  { src: path.join(root, "app", "release.json"), dst: path.join(stashDir, "release.json") },
  { src: path.join(root, "app", "og"), dst: path.join(stashDir, "og") },
];

fs.mkdirSync(stashDir, { recursive: true });

const moved = [];
try {
  for (const item of stashedPaths) {
    if (fs.existsSync(item.src)) {
      fs.renameSync(item.src, item.dst);
      moved.push(item);
    }
  }
  fs.rmSync(path.join(root, ".next"), { recursive: true, force: true });
  fs.rmSync(path.join(root, "out"), { recursive: true, force: true });

  execSync("npx next build", {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, MAATU_MOBILE_EXPORT: "1" },
  });
} finally {
  for (const item of moved.reverse()) {
    if (fs.existsSync(item.dst)) {
      fs.renameSync(item.dst, item.src);
    }
  }
  fs.rmSync(stashDir, { recursive: true, force: true });
}
