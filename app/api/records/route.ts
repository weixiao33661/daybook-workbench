import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { records } from "../../../db/schema";

export const dynamic = "force-dynamic";
const date = z.string().refine(value => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
});
const fields = z.object({
  body: z.string().trim().min(1).max(12000), project: z.string().trim().max(100),
  person: z.string().trim().max(100), action: z.string().trim().max(500), waiting: z.boolean(), due: date,
}).refine(f => f.action || (!f.due && !f.waiting));
const create = z.object({ id: z.string().uuid(), fields });
const update = z.discriminatedUnion("change", [
  z.object({ change: z.literal("done"), id: z.string().uuid(), revision: z.number().int().positive(), done: z.boolean() }),
  z.object({ change: z.literal("edit"), id: z.string().uuid(), revision: z.number().int().positive(), fields }),
]);
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const unauthorized = () => reply({ error: "请先登录工作台。" }, 401);
function fromThisSite(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
function expose({ owner: _owner, ...row }: typeof records.$inferSelect) { return row; }

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return unauthorized();
  const rows = await getDb().select().from(records).where(eq(records.owner, user.userId)).orderBy(desc(records.created), desc(records.id));
  return reply({ rows: rows.map(expose) });
}
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return unauthorized();
  if (!fromThisSite(request)) return reply({ error: "请求来源无效。" }, 403);
  const parsed = create.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "请检查记录内容和日期。" }, 400);
  const { id, fields } = parsed.data;
  const db = getDb();
  const [inserted] = await db.insert(records).values({ ...fields, id, owner: user.userId, created: Date.now(), done: false, revision: 1 }).onConflictDoNothing().returning();
  if (inserted) return reply({ row: expose(inserted) }, 201);
  const [existing] = await db.select().from(records).where(and(eq(records.owner, user.userId), eq(records.id, id)));
  return reply({ row: expose(existing) });
}
export async function PATCH(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return unauthorized();
  if (!fromThisSite(request)) return reply({ error: "请求来源无效。" }, 403);
  const parsed = update.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "记录格式无效。" }, 400);
  const item = parsed.data;
  const values = item.change === "done" ? { done: item.done } : { ...item.fields, ...(!item.fields.action ? { done: false } : {}) };
  const [row] = await getDb().update(records).set({ ...values, revision: sql`${records.revision} + 1` }).where(and(
    eq(records.owner, user.userId), eq(records.id, item.id), eq(records.revision, item.revision),
  )).returning();
  if (!row) return reply({ error: "这条记录已在另一台设备上更新，请重新打开后修改。" }, 409);
  return reply({ row: expose(row) });
}
