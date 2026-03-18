import type { Express } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { startTelegramBot, sendOwnerNotification } from "./telegram";
import { chatWithGeminiWeb } from "./gemini";
import { config } from "./config";
import { registerPythonBotRoutes } from "./backend_py";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get(api.days.list.path, async (req, res) => {
    const category = req.query.category as string | undefined;
    if (category) {
      const days = await storage.getDaysByCategory(category);
      return res.json(days);
    }
    const days = await storage.getDays();
    res.json(days);
  });

  app.get(api.days.get.path, async (req, res) => {
    const day = await storage.getDay(Number(req.params.id));
    if (!day) {
      return res.status(404).json({ message: 'Day not found' });
    }
    res.json(day);
  });

  app.post(api.days.create.path, async (req, res) => {
    try {
      const input = api.days.create.input.parse(req.body);
      const day = await storage.createDay(input);
      res.status(201).json(day);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  app.put(api.days.update.path, async (req, res) => {
    try {
      const input = api.days.update.input.parse(req.body);
      const day = await storage.updateDay(Number(req.params.id), input);
      if (!day) {
        return res.status(404).json({ message: 'Day not found' });
      }
      res.json(day);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  app.delete(api.days.delete.path, async (req, res) => {
    const day = await storage.getDay(Number(req.params.id));
    if (!day) {
      return res.status(404).json({ message: 'Day not found' });
    }
    await storage.deleteDay(Number(req.params.id));
    res.status(204).send();
  });

  const existingGym = await storage.getDaysByCategory("gym");
  if (existingGym.length === 0) {
    const gymSeed = [
      { dayNumber: 1, status: "Logged", category: "gym", exercises: ["Back Squat: 25kg (55 lb) \u2014 3\u00D710", "Leg Press: 80kg (176 lb) \u2014 3\u00D712", "Leg Extension: 25kg (55 lb) \u2014 3\u00D715", "Diamond Push-ups \u2014 2\u00D715", "Walk: 30 min"] },
      { dayNumber: 2, status: "Logged", category: "gym", exercises: ["Back Squat: 30kg (66 lb) \u2014 4\u00D710", "Romanian Deadlift: 30kg (66 lb) \u2014 3\u00D712", "Walking Lunges (DB): 10kg each (22 lb each) \u2014 3\u00D712/leg", "Plank \u2014 2\u00D745 sec", "Walk: 45 min"] },
      { dayNumber: 3, status: "Logged", category: "gym", exercises: ["Back Squat: 35kg (77 lb) \u2014 4\u00D710", "Leg Press: 100kg (220 lb) \u2014 4\u00D712", "Seated Leg Curl: 25kg (55 lb) \u2014 3\u00D715", "Calf Raises: 60kg (132 lb) \u2014 4\u00D715", "Walk: 45 min"] },
      { dayNumber: 4, status: "Logged", category: "gym", exercises: ["Back Squat: 40kg (88 lb) \u2014 5\u00D78", "Bulgarian Split Squat (DB): 12.5kg each (28 lb each) \u2014 3\u00D710/leg", "Leg Extension: 30kg (66 lb) \u2014 4\u00D712", "Diamond Push-ups \u2014 3\u00D715", "Walk: 60 min"] },
      { dayNumber: 5, status: "Logged", category: "gym", exercises: ["Back Squat: 45kg (99 lb) \u2014 5\u00D78", "Romanian Deadlift: 45kg (99 lb) \u2014 4\u00D710", "Leg Press: 120kg (265 lb) \u2014 4\u00D712", "Cable Crunch \u2014 3\u00D715", "Walk: 60 min"] },
      { dayNumber: 6, status: "Logged", category: "gym", exercises: ["Back Squat: 50kg (110 lb) \u2014 4\u00D76", "Lat Pulldown: 40kg (88 lb) \u2014 4\u00D710", "Seated Row: 40kg (88 lb) \u2014 3\u00D710", "Incline DB Press: 12.5kg each (28 lb each) \u2014 3\u00D710", "Jog: 8 min"] },
      { dayNumber: 7, status: "Logged", category: "gym", exercises: ["Back Squat: 60kg (132 lb) \u2014 5\u00D76", "Leg Press: 140kg (309 lb) \u2014 4\u00D710", "Leg Extension: 35kg (77 lb) \u2014 4\u00D712", "Calf Raises: 80kg (176 lb) \u2014 4\u00D712", "Walk: 90 min"] },
      { dayNumber: 8, status: "Logged", category: "gym", exercises: ["Back Squat: 70kg (154 lb) \u2014 5\u00D75", "Romanian Deadlift: 60kg (132 lb) \u2014 4\u00D78", "Walking Lunges (DB): 15kg each (33 lb each) \u2014 3\u00D710/leg", "Plank \u2014 2\u00D760 sec", "Walk: 60 min"] },
      { dayNumber: 9, status: "Logged", category: "gym", exercises: ["Back Squat: 75kg (165 lb) \u2014 6\u00D74", "Leg Press: 160kg (353 lb) \u2014 4\u00D710", "Seated Leg Curl: 35kg (77 lb) \u2014 3\u00D712", "Cable Lateral Raise: 7.5kg (17 lb) \u2014 3\u00D715/side", "Walk: 60 min"] },
      { dayNumber: 10, status: "Logged", category: "gym", exercises: ["Back Squat: 80kg (176 lb) \u2014 3\u00D75 (lighter day)", "Bench Press: 50kg (110 lb) \u2014 4\u00D78", "Triceps Pushdown: 25kg (55 lb) \u2014 3\u00D712", "DB Curls: 12.5kg each (28 lb each) \u2014 3\u00D712", "Walk: 45 min"] },
      { dayNumber: 11, status: "Logged", category: "gym", exercises: ["Back Squat: 85kg (187 lb) \u2014 5\u00D74", "Romanian Deadlift: 70kg (154 lb) \u2014 4\u00D76", "Bulgarian Split Squat (DB): 17.5kg each (39 lb each) \u2014 3\u00D78/leg", "Hanging Knee Raises \u2014 3\u00D712", "Walk: 60 min"] },
      { dayNumber: 12, status: "Logged", category: "gym", exercises: ["Back Squat: 90kg (198 lb) \u2014 5\u00D73", "Leg Press: 180kg (397 lb) \u2014 4\u00D78", "Leg Extension: 40kg (88 lb) \u2014 4\u00D710", "Calf Raises: 100kg (220 lb) \u2014 4\u00D712", "Jog: 7 min"] },
      { dayNumber: 13, status: "Logged", category: "gym", exercises: ["Back Squat: 95kg (209 lb) \u2014 6\u00D73", "Seated Row: 50kg (110 lb) \u2014 4\u00D78", "Incline DB Press: 17.5kg each (39 lb each) \u2014 4\u00D78", "Face Pulls: 20kg (44 lb) \u2014 3\u00D715", "Walk: 90 min"] },
      { dayNumber: 14, status: "Logged", category: "gym", exercises: ["Back Squat: 100kg (220 lb) \u2014 5\u00D72 + 1\u00D7AMRAP (6 reps)", "Romanian Deadlift: 80kg (176 lb) \u2014 4\u00D75", "Walking Lunges (DB): 20kg each (44 lb each) \u2014 3\u00D78/leg", "Plank \u2014 2\u00D760 sec", "Walk: 120 min"] },
      { dayNumber: 15, status: "Logged", category: "gym", exercises: ["Back Squat: 110kg (243 lb) \u2014 1\u00D75 (PR set) + 3\u00D73 back-off at 95kg (209 lb)", "Leg Press: 200kg (441 lb) \u2014 4\u00D78", "Bulgarian Split Squat (DB): 22.5kg each (50 lb each) \u2014 3\u00D78/leg", "Diamond Push-ups \u2014 3\u00D715", "Loaded Walk: 60\u201390 min"] },
    ];
    for (const day of gymSeed) {
      await storage.createDay(day);
    }
  }

  app.post("/api/visitor", async (req, res) => {
    try {
      const { fingerprint, referrer } = req.body;
      if (!fingerprint) return res.status(400).json({ message: "fingerprint required" });

      const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "";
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

      const notification = `\u{1F4F2} <b>New Visitor Alert!</b>
\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
\u{1F310} Vendor: <b>${vendorName}</b>
\u{1F195} Unique?: <b>${result.isNew ? "Yes" : "No"}</b>
\u{1F4CD} Location: ${city}, ${country}
\u{1F552} Time: ${timeStr}
\u{1F465} Total unique visitors: <b>${result.totalUnique}</b>`;

      sendOwnerNotification(notification);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  const existingSupplements = await storage.getSupplements();
  if (existingSupplements.length === 0) {
    const defaultSupplements = [
      { name: "Creatine", amount: "5g", color: "#7c5cff" },
      { name: "Whey", amount: "132g (33g = 50g of protein)", color: "#38bdf8" },
      { name: "Caffeine", amount: "700mg", color: "#f59e0b" },
      { name: "L-Citrulline", amount: "8,000 mg", color: "#22c55e" },
      { name: "Beta-Alanine", amount: "3,200 mg", color: "#ec4899" },
      { name: "L-Theanine", amount: "400 mg", color: "#a78bfa" },
      { name: "Dicaffeine Malate", amount: "300 mg", color: "#f97316" },
      { name: "BioPerine (Piperine 50:1)", amount: "4.8 mg", color: "#14b8a6" },
      { name: "Capsaicine", amount: "3 mg", color: "#ef4444" },
      { name: "Neurocore Secret Blend", amount: "5,523 mg", color: "#8b5cf6" },
    ];
    for (const s of defaultSupplements) {
      await storage.addSupplement(s.name, s.amount, s.color);
    }
  }

  app.get("/api/supplements", async (_req, res) => {
    const supplements = await storage.getSupplements();
    res.json(supplements);
  });

  app.get("/api/personal-bests", async (_req, res) => {
    try {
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
      res.json(merged);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/personal-bests", async (req, res) => {
    try {
      const { key, value } = req.body;
      if (!key || value === undefined) return res.status(400).json({ message: "key and value required" });
      const result = await storage.setPersonalBest(key, value);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/quote", async (_req, res) => {
    try {
      const content = await storage.getQuote();
      res.json({ content });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/quote", async (req, res) => {
    try {
      const { content } = req.body;
      if (!content) return res.status(400).json({ message: "content required" });
      await storage.setQuote(content);
      res.json({ ok: true, content });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/profile-images", async (_req, res) => {
    try {
      const images = await storage.getProfileImages();
      res.json(images);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/profile-images", async (req, res) => {
    try {
      const { password, type, data, mimeType } = req.body;
      const WEB_OWNER_PASSWORD = "john123";
      if (password !== WEB_OWNER_PASSWORD) {
        return res.status(403).json({ message: "Invalid password" });
      }
      if (!type || !["before", "now"].includes(type)) {
        return res.status(400).json({ message: "type must be 'before' or 'now'" });
      }
      if (!data) return res.status(400).json({ message: "image data required" });
      await storage.setProfileImage(type, data, mimeType || "image/jpeg");
      res.json({ ok: true, message: `${type} image updated successfully` });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  const WEB_OWNER_PASSWORD = "john123";

  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history, isOwner, password, pendingAction } = req.body;
      if (!message) return res.status(400).json({ message: "message required" });

      const ownerMode = isOwner === true;
      let passwordVerified = false;

      if (ownerMode && password === WEB_OWNER_PASSWORD) {
        passwordVerified = true;
      }

      if (pendingAction && passwordVerified) {
        const action = JSON.parse(pendingAction);
        if (action.functionName && action.args) {
          const { executeFunction } = await import("./gemini");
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

          const visitorMsg = `\u{1F4AC} <b>Web Chat (Owner)</b>
\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
\u{1F464} John: ${message.substring(0, 500)}
\u{1F916} Result: ${responseText.substring(0, 500)}`;
          sendOwnerNotification(visitorMsg);

          return res.json({
            response: responseText,
            requiresPassword: false,
            actionPerformed: action.functionName,
          });
        }
      }

      const result = await chatWithGeminiWeb(message, history || [], ownerMode, passwordVerified);

      const label = ownerMode ? "Owner" : "Visitor";
      const visitorMsg = `\u{1F4AC} <b>Web Chat (${label})</b>
\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
\u{1F464} ${label}: ${message.substring(0, 500)}
\u{1F916} AI: ${result.text.substring(0, 500)}`;
      sendOwnerNotification(visitorMsg);

      res.json({
        response: result.text,
        requiresPassword: result.requiresPassword || false,
        pendingAction: result.pendingAction,
        actionPerformed: result.actionPerformed,
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/backup/download", async (_req, res) => {
    try {
      const data = await storage.exportAllData();
      const jsonStr = JSON.stringify(data, null, 2);
      const now = new Date().toISOString().replace(/[:.]/g, "-").substring(0, 19);
      res.setHeader("Content-Disposition", `attachment; filename="lockin_backup_${now}.json"`);
      res.setHeader("Content-Type", "application/json");
      res.send(jsonStr);
      await storage.logBackup("download", `Web backup, ${jsonStr.length} bytes`);
      sendOwnerNotification(`\u{1F4BE} <b>Backup Downloaded</b> via web (${(jsonStr.length / 1024).toFixed(1)} KB)`);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/backup/upload", async (req, res) => {
    try {
      const { password, data } = req.body;
      if (password !== WEB_OWNER_PASSWORD) {
        return res.status(403).json({ message: "Invalid password" });
      }
      if (!data) return res.status(400).json({ message: "No backup data provided" });
      await storage.importAllData(data);
      await storage.logBackup("restore", `Web restore, ${JSON.stringify(data).length} bytes`);
      sendOwnerNotification(`\u{1F4E5} <b>Backup Restored</b> via web chat`);
      res.json({ ok: true, message: "Backup restored successfully" });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/export/:category", async (req, res) => {
    try {
      const category = req.params.category;
      if (!["gym"].includes(category)) {
        return res.status(400).json({ message: "Invalid category. Use 'gym'" });
      }
      const days = await storage.getDaysByCategory(category);
      const sorted = days.sort((a: any, b: any) => a.dayNumber - b.dayNumber);
      const now = new Date().toISOString().replace(/[:.]/g, "-").substring(0, 19);
      res.setHeader("Content-Disposition", `attachment; filename="${category}_logs_${now}.json"`);
      res.setHeader("Content-Type", "application/json");
      res.send(JSON.stringify({ category, total: sorted.length, exportedAt: new Date().toISOString(), days: sorted }, null, 2));
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/calendar", async (_req, res) => {
    try {
      const events = await storage.getCalendarEvents();
      res.json(events);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/calendar/:date", async (req, res) => {
    try {
      const event = await storage.getCalendarEventByDate(req.params.date);
      if (!event) return res.status(404).json({ message: "No event for this date" });
      res.json(event);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/calendar/:date", async (req, res) => {
    try {
      const { date } = req.params;
      const { target, exercises, notes } = req.body;
      if (!target) return res.status(400).json({ message: "target is required" });
      const event = await storage.setCalendarEvent(date, target, exercises || [], notes || "");
      res.json(event);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/calendar/:date", async (req, res) => {
    try {
      await storage.deleteCalendarEvent(req.params.date);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  registerPythonBotRoutes(app);

  startTelegramBot().catch(err => console.error("Failed to start Telegram bot:", err));

  return httpServer;
}
