import type { Handler, HandlerEvent, HandlerContext } from "@netlify/functions";
import { storage } from "../../server/storage";
import { chatWithGeminiWeb, executeFunction } from "../../server/gemini";
import { sendOwnerNotification } from "../../server/telegram";

function json(statusCode: number, body: any) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    },
    body: JSON.stringify(body),
  };
}

function getPath(event: HandlerEvent): string {
  const path = event.path || "/";
  const prefixes = ["/.netlify/functions/api", "/api"];
  for (const prefix of prefixes) {
    if (path === prefix) return "/";
    if (path.startsWith(`${prefix}/`)) return path.slice(prefix.length);
  }
  return path;
}

function parseBody(event: HandlerEvent): any {
  if (!event.body) return {};
  try {
    return JSON.parse(event.body);
  } catch {
    return {};
  }
}

const WEB_OWNER_PASSWORD = "john123";

const handler: Handler = async (event: HandlerEvent, _context: HandlerContext) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      },
      body: "",
    };
  }

  const path = getPath(event);
  const method = event.httpMethod;

  try {
    // ── Days ────────────────────────────────────────────────────────────────
    if (path === "/days" && method === "GET") {
      const category = event.queryStringParameters?.category;
      if (category) {
        const days = await storage.getDaysByCategory(category);
        return json(200, days);
      }
      const days = await storage.getDaysByCategory("gym");
      return json(200, days);
    }

    const dayMatch = path.match(/^\/days\/(\d+)$/);
    if (dayMatch) {
      const id = Number(dayMatch[1]);
      if (method === "GET") {
        const day = await storage.getDay(id);
        if (!day) return json(404, { message: "Day not found" });
        return json(200, day);
      }
      if (method === "PUT") {
        const body = parseBody(event);
        const day = await storage.updateDay(id, body);
        if (!day) return json(404, { message: "Day not found" });
        return json(200, day);
      }
      if (method === "DELETE") {
        const day = await storage.getDay(id);
        if (!day) return json(404, { message: "Day not found" });
        await storage.deleteDay(id);
        return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*" }, body: "" };
      }
    }

    if (path === "/days" && method === "POST") {
      const body = parseBody(event);
      const day = await storage.createDay({ ...body, category: "gym" });
      return json(201, day);
    }

    // ── Personal Bests ────────────────────────────────────────────────────
    if (path === "/personal-bests" && method === "GET") {
      const DEFAULTS = [
        { key: "leg_press", label: "LEG PRESS", value: "" },
        { key: "free_bar_squat", label: "FREE BAR SQUATS", value: "" },
        { key: "smith_squat", label: "SMITH MACHINE SQUATS", value: "" },
        { key: "bench_press", label: "BENCH PRESS", value: "" },
        { key: "deadlift", label: "DEAD LIFT", value: "" },
        { key: "arm_curl", label: "1 ARM CURL", value: "" },
      ];
      const saved = await storage.getPersonalBests();
      const merged = DEFAULTS.map(def => {
        const found = saved.find(s => s.key === def.key);
        return found ? { key: found.key, label: found.label, value: found.value } : def;
      });
      return json(200, merged);
    }

    if (path === "/personal-bests" && method === "POST") {
      const body = parseBody(event);
      const { key, value } = body;
      if (!key || value === undefined) return json(400, { message: "key and value required" });
      const result = await storage.setPersonalBest(key, value);
      return json(200, result);
    }

    // ── Quote ─────────────────────────────────────────────────────────────
    if (path === "/quote" && method === "GET") {
      const content = await storage.getQuote();
      return json(200, { content });
    }

    if (path === "/quote" && method === "POST") {
      const body = parseBody(event);
      const { content } = body;
      if (!content) return json(400, { message: "content required" });
      await storage.setQuote(content);
      return json(200, { ok: true, content });
    }

    // ── Profile Images ────────────────────────────────────────────────────
    if (path === "/profile-images" && method === "GET") {
      const images = await storage.getProfileImages();
      return json(200, images);
    }

    if (path === "/profile-images" && method === "POST") {
      const body = parseBody(event);
      const { password, type, data, mimeType } = body;
      if (password !== WEB_OWNER_PASSWORD) return json(403, { message: "Invalid password" });
      if (!type || !["before", "now"].includes(type)) return json(400, { message: "type must be 'before' or 'now'" });
      if (!data) return json(400, { message: "image data required" });
      await storage.setProfileImage(type, data, mimeType || "image/jpeg");
      return json(200, { ok: true, message: `${type} image updated successfully` });
    }

    // ── Supplements ───────────────────────────────────────────────────────
    if (path === "/supplements" && method === "GET") {
      const supplements = await storage.getSupplements();
      return json(200, supplements);
    }

    if (path === "/supplements" && method === "POST") {
      const body = parseBody(event);
      const { name, amount, color } = body;
      if (!name || !amount) return json(400, { message: "name and amount required" });
      const s = await storage.addSupplement(name, amount, color || "#7c5cff");
      return json(201, s);
    }

    const suppMatch = path.match(/^\/supplements\/(\d+)$/);
    if (suppMatch) {
      const id = Number(suppMatch[1]);
      if (method === "PUT") {
        const body = parseBody(event);
        const updated = await storage.updateSupplement(id, body);
        if (!updated) return json(404, { message: "Supplement not found" });
        return json(200, updated);
      }
      if (method === "DELETE") {
        await storage.deleteSupplement(id);
        return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*" }, body: "" };
      }
    }

    // ── Calendar Events ───────────────────────────────────────────────────
    if (path === "/calendar" && method === "GET") {
      const events = await storage.getCalendarEvents();
      return json(200, events);
    }

    const calendarMatch = path.match(/^\/calendar\/(\d{4}-\d{2}-\d{2})$/);
    if (calendarMatch) {
      const date = calendarMatch[1];
      if (method === "GET") {
        const ev = await storage.getCalendarEvent(date);
        if (!ev) return json(404, { message: "No event for this date" });
        return json(200, ev);
      }
      if (method === "POST") {
        const body = parseBody(event);
        const { target, exercises, notes } = body;
        if (!target) return json(400, { message: "target required" });
        const ev = await storage.setCalendarEvent(date, target, exercises || [], notes || "");
        return json(200, ev);
      }
      if (method === "DELETE") {
        await storage.deleteCalendarEvent(date);
        return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*" }, body: "" };
      }
    }

    // ── Backup Download ───────────────────────────────────────────────────
    if (path === "/backup/download" && method === "GET") {
      const data = await storage.exportAllData();
      const jsonStr = JSON.stringify(data, null, 2);
      const now = new Date().toISOString().replace(/[:.]/g, "-").substring(0, 19);
      try { await storage.logBackup("download", `Web backup via Netlify, ${jsonStr.length} bytes`); } catch {}
      try { await sendOwnerNotification(`💾 <b>Backup Downloaded</b> via web (${(jsonStr.length / 1024).toFixed(1)} KB)`); } catch {}
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="lockin_backup_${now}.json"`,
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-cache",
        },
        body: jsonStr,
      };
    }

    // ── Backup Upload / Restore ────────────────────────────────────────────
    if (path === "/backup/upload" && method === "POST") {
      const body = parseBody(event);
      const { password, data } = body;
      if (password !== WEB_OWNER_PASSWORD) return json(403, { message: "Invalid password" });
      if (!data) return json(400, { message: "No backup data provided" });
      await storage.importAllData(data);
      try { await storage.logBackup("restore", `Web restore via Netlify, ${JSON.stringify(data).length} bytes`); } catch {}
      try { await sendOwnerNotification(`📥 <b>Backup Restored</b> via web`); } catch {}
      return json(200, { ok: true, message: "Backup restored successfully" });
    }

    // ── Visitor Tracking ──────────────────────────────────────────────────
    if (path === "/visitor" && method === "POST") {
      const body = parseBody(event);
      const { fingerprint, referrer } = body;
      if (!fingerprint) return json(400, { message: "fingerprint required" });

      const ip = event.headers["x-forwarded-for"] || event.headers["client-ip"] || "";
      const ipStr = Array.isArray(ip) ? ip[0] : ip;

      let country = "Unknown";
      let city = "Unknown";
      try {
        const geoRes = await fetch(`http://ip-api.com/json/${ipStr.split(",")[0].trim()}?fields=country,city`);
        if (geoRes.ok) {
          const geoData = await geoRes.json() as any;
          if (geoData.country) country = geoData.country;
          if (geoData.city) city = geoData.city;
        }
      } catch {}

      const ref = referrer || "direct";
      const result = await storage.addVisitor(fingerprint, ref, country, city);

      let vendorName = "Direct Link";
      const refLower = ref.toLowerCase();
      if (refLower.includes("facebook") || refLower.includes("fb.")) vendorName = "Facebook";
      else if (refLower.includes("instagram")) vendorName = "Instagram";
      else if (refLower.includes("twitter") || refLower.includes("x.com")) vendorName = "Twitter/X";
      else if (refLower.includes("tiktok")) vendorName = "TikTok";
      else if (refLower.includes("google")) vendorName = "Google";
      else if (refLower.includes("youtube")) vendorName = "YouTube";
      else if (ref && ref !== "direct" && ref !== "") {
        try { vendorName = new URL(ref).hostname; } catch { vendorName = ref.substring(0, 50); }
      }

      const now = new Date();
      const timeStr = now.toLocaleString("en-US", { timeZone: "Asia/Manila", hour12: true, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });

      const notification = `📲 <b>New Visitor Alert!</b>\n────────────────────\n🌐 Vendor: <b>${vendorName}</b>\n🆕 Unique?: <b>${result.isNew ? "Yes" : "No"}</b>\n📍 Location: ${city}, ${country}\n🕒 Time: ${timeStr}\n👥 Total unique visitors: <b>${result.totalUnique}</b>`;

      try { await sendOwnerNotification(notification); } catch {}
      return json(200, { ok: true });
    }

    // ── AI Chat ───────────────────────────────────────────────────────────
    if (path === "/chat" && method === "POST") {
      const body = parseBody(event);
      const { message, history, isOwner, password, pendingAction: pAction } = body;
      if (!message) return json(400, { message: "message required" });

      const ownerMode = isOwner === true;
      let passwordVerified = false;
      if (ownerMode && password === WEB_OWNER_PASSWORD) passwordVerified = true;

      if (pAction && passwordVerified) {
        try {
          const action = JSON.parse(pAction);
          if (action.functionName && action.args) {
            const fnResult = await executeFunction(action.functionName, action.args);
            let responseText = "Action completed successfully!";
            try {
              const parsed = JSON.parse(fnResult);
              responseText = parsed.success
                ? (parsed.message || "Action completed successfully!")
                : (parsed.error || "Something went wrong.");
            } catch {
              responseText = fnResult || "Action completed successfully!";
            }
            try { await sendOwnerNotification(`💬 <b>Web Chat (Owner)</b>\n────────────────────\n👤 John: ${message.substring(0, 500)}\n🤖 Result: ${responseText.substring(0, 500)}`); } catch {}
            return json(200, { response: responseText, requiresPassword: false, actionPerformed: action.functionName });
          }
        } catch {}
      }

      const result = await chatWithGeminiWeb(message, history || [], ownerMode, passwordVerified);

      const label = ownerMode ? "Owner" : "Visitor";
      try { await sendOwnerNotification(`💬 <b>Web Chat (${label})</b>\n────────────────────\n👤 ${label}: ${message.substring(0, 500)}\n🤖 AI: ${result.text.substring(0, 500)}`); } catch {}

      return json(200, {
        response: result.text,
        requiresPassword: result.requiresPassword || false,
        pendingAction: result.pendingAction,
        actionPerformed: result.actionPerformed,
      });
    }

    // ── Health ────────────────────────────────────────────────────────────
    if (path === "/health" && method === "GET") {
      return json(200, { status: "ok" });
    }

    return json(404, { message: "Not found" });
  } catch (err: any) {
    console.error("API error:", err);
    return json(500, { message: err.message || "Internal Server Error" });
  }
};

export { handler };
