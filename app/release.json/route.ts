import { version } from "@/package.json";

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    product: "maatu",
    version,
    revision: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    changelog: "/changelog.html",
  });
}
