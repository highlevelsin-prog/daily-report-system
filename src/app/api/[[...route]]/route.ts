import { Hono } from "hono";
import { handle } from "hono/vercel";
import { injectUser } from "@/lib/hono-auth";
import { workLogsRouter } from "@/server/routes/work-logs";

const app = new Hono().basePath("/api");

app.get("/health", (c) => c.json({ success: true, data: { ok: true } }));

app.use("/*", injectUser());

// Work Log CRUD 라우트 마운트 (/api/reports/:reportId/work-logs/...)
app.route("/reports", workLogsRouter);

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);
