import { getStore } from "@netlify/blobs";

const STORE = "massage-intake";
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

const bangkokDate = (d = new Date()) =>
  new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

function isAdmin(req) {
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  return !!pass && req.headers.get("x-admin-password") === pass;
}

const str = (v, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanIntake(b) {
  const screening = {};
  if (b.screening && typeof b.screening === "object") {
    for (const [k, v] of Object.entries(b.screening)) screening[str(k, 30)] = v === "yes" ? "yes" : "no";
  }
  return {
    lang: b.lang === "en" ? "en" : "th",
    mode: b.mode === "staff" ? "staff" : "self",
    name: str(b.name, 120), nationality: str(b.nationality, 60), team: str(b.team, 120),
    sport: str(b.sport, 80), position: str(b.position, 80),
    dominant: str(b.dominant, 10), next: str(b.next, 10), type: str(b.type, 10),
    screening, meds: str(b.meds), specify: str(b.specify, 1000),
    pain: Array.isArray(b.pain) ? b.pain.slice(0, 80).map((p) => str(p, 40)) : [],
    painLevel: Number.isInteger(b.painLevel) && b.painLevel >= 0 && b.painLevel <= 10 ? b.painLevel : null,
    consent: b.consent === true, signName: str(b.signName, 120),
  };
}

export default async (req) => {
  const store = getStore({ name: STORE, consistency: "strong" });
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const [resource, id] = parts;

  try {
    if (resource === "check" && !Netlify.env.get("ADMIN_PASSWORD")) return json({ error: "no_password" }, 503);
    if (resource === "check") return isAdmin(req) ? json({ ok: true }) : json({ error: "unauthorized" }, 401);
    // ผู้รับบริการประเมินความพึงพอใจ (ผูกกับเลขคิวของวันนี้)
    if (resource === "survey" && req.method === "POST") {
      let b;
      try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const queue = parseInt(b.queue, 10);
      const ratings = Array.isArray(b.ratings) ? b.ratings.map((x) => parseInt(x, 10)) : [];
      if (ratings.length !== 5 || ratings.some((x) => !(x >= 1 && x <= 5)))
        return json({ error: "invalid" }, 400);
      const day = bangkokDate();
      // ไม่ระบุเลขคิว: เก็บเป็นแบบประเมินไม่ระบุตัวตน
      if (!queue) {
        const now = new Date();
        const key = `${now.toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
        await store.setJSON(`s/${key}`, { id: key, day, ratings, comment: str(b.comment, 1000), lang: b.lang === "en" ? "en" : "th", at: now.toISOString() });
        return json({ ok: true, anonymous: true });
      }
      let id = await store.get(`q/${day}/${queue}`, { type: "json" });
      if (!id) {
        const { blobs } = await store.list({ prefix: "r/" });
        for (const bl of blobs) {
          const r = await store.get(bl.key, { type: "json" });
          if (r && r.day === day && r.queue === queue) { id = r.id; break; }
        }
      }
      const rec = id && (await store.get(`r/${id}`, { type: "json" }));
      if (!rec) return json({ error: "queue_not_found" }, 404);
      if (rec.survey) return json({ error: "already_rated" }, 409);
      rec.survey = { ratings, comment: str(b.comment, 1000), lang: b.lang === "en" ? "en" : "th", at: new Date().toISOString() };
      await store.setJSON(`r/${id}`, rec);
      return json({ ok: true });
    }

    if (resource !== "intake" && resource !== "survey") return json({ error: "not found" }, 404);

    // ผู้รับบริการส่งแบบฟอร์ม
    if (req.method === "POST" && !id) {
      let body;
      try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const rec = cleanIntake(body);
      if (!rec.name || !rec.nationality || !rec.sport || !rec.type || !rec.consent || !rec.signName)
        return json({ error: "missing required fields" }, 400);
      const now = new Date();
      const day = bangkokDate(now);
      const counterKey = `counter/${day}`;
      const n = ((await store.get(counterKey, { type: "json" })) || 0) + 1;
      await store.setJSON(counterKey, n);
      const key = `${now.toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
      const full = {
        ...rec, id: key, createdAt: now.toISOString(), day, queue: n,
        flagged: Object.values(rec.screening).includes("yes"),
        status: "waiting", therapist: {},
      };
      await store.setJSON(`r/${key}`, full);
      await store.setJSON(`q/${day}/${n}`, key);
      return json({ ok: true, id: key, queue: n });
    }

    if (!isAdmin(req)) return json({ error: "unauthorized" }, 401);


    if (resource === "survey" && req.method === "GET") {
      const { blobs } = await store.list({ prefix: "s/" });
      const from = url.searchParams.get("from"), to = url.searchParams.get("to");
      const list = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean)
        .filter((r) => (!from || r.day >= from) && (!to || r.day <= to));
      return json(list);
    }
    if (resource === "survey" && id && req.method === "DELETE") {
      await store.delete(`s/${id}`);
      return json({ ok: true });
    }

    if (req.method === "GET" && !id) {
      const { blobs } = await store.list({ prefix: "r/" });
      const from = url.searchParams.get("from"), to = url.searchParams.get("to");
      const recs = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean)
        .filter((r) => (!from || r.day >= from) && (!to || r.day <= to))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json(recs);
    }

    if (id && req.method === "PUT") {
      const cur = await store.get(`r/${id}`, { type: "json" });
      if (!cur) return json({ error: "not found" }, 404);
      const b = await req.json();
      const t = b.therapist || {};
      cur.therapist = {
        result: str(t.result, 20), techniques: Array.isArray(t.techniques) ? t.techniques.map((x) => str(x, 40)).slice(0, 10) : [],
        techOther: str(t.techOther, 100), area: str(t.area, 200), minutes: str(t.minutes, 10), pressure: str(t.pressure, 20),
        painBefore: str(t.painBefore, 3), painAfter: str(t.painAfter, 3), notes: str(t.notes, 1000),
        staff: str(t.staff, 120), finishedAt: str(t.finishedAt, 10),
      };
      if (["waiting", "done", "referred", "cancelled"].includes(b.status)) cur.status = b.status;
      cur.updatedAt = new Date().toISOString();
      await store.setJSON(`r/${id}`, cur);
      return json(cur);
    }

    if (id && req.method === "DELETE") {
      await store.delete(`r/${id}`);
      return json({ ok: true });
    }

    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: "server error", detail: String(e && e.message || e) }, 500);
  }
};

export const config = { path: "/api/*" };
