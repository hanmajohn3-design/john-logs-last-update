import type { Express } from "express";
import { storage } from "./storage";

const PYTHON_BOT_SECRET = process.env.SESSION_SECRET || "lockin-bot-secret";

const PYTHON_BOT_HOST = process.env.PYTHON_BOT_HOST || "https://your-python-host.pythonanywhere.com";

export function registerPythonBotRoutes(app: Express) {
  app.get("/api/py/days", async (_req, res) => {
    try {
      const days = await storage.getDaysByCategory("gym");
      const sorted = days.sort((a: any, b: any) => a.dayNumber - b.dayNumber);
      res.json({ ok: true, category: "gym", total: sorted.length, days: sorted });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.get("/api/py/personal-bests", async (_req, res) => {
    try {
      const bests = await storage.getPersonalBests();
      res.json({ ok: true, personalBests: bests });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.get("/api/py/supplements", async (_req, res) => {
    try {
      const supplements = await storage.getSupplements();
      res.json({ ok: true, supplements });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.get("/api/py/quote", async (_req, res) => {
    try {
      const content = await storage.getQuote();
      res.json({ ok: true, content });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.post("/api/py/save-day", async (req, res) => {
    try {
      const { secret, dayNumber, exercises, status } = req.body;
      if (secret !== PYTHON_BOT_SECRET) {
        return res.status(403).json({ ok: false, message: "Unauthorized" });
      }
      const existing = await storage.getDayByNumberAndCategory(dayNumber, "gym");
      if (existing) {
        const updated = await storage.updateDay(existing.id, { exercises: exercises || existing.exercises, status: status || existing.status });
        return res.json({ ok: true, message: "Day updated", day: updated });
      }
      const day = await storage.createDay({ dayNumber, status: status || "Logged", exercises: exercises || [], category: "gym" });
      res.json({ ok: true, message: "Day saved", day });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.post("/api/py/set-personal-best", async (req, res) => {
    try {
      const { secret, key, value } = req.body;
      if (secret !== PYTHON_BOT_SECRET) {
        return res.status(403).json({ ok: false, message: "Unauthorized" });
      }
      const result = await storage.setPersonalBest(key, value);
      res.json({ ok: true, personalBest: result });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.post("/api/py/set-quote", async (req, res) => {
    try {
      const { secret, content } = req.body;
      if (secret !== PYTHON_BOT_SECRET) {
        return res.status(403).json({ ok: false, message: "Unauthorized" });
      }
      await storage.setQuote(content);
      res.json({ ok: true, message: "Quote updated", content });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.post("/api/py/backup", async (req, res) => {
    try {
      const { secret } = req.body;
      if (secret !== PYTHON_BOT_SECRET) {
        return res.status(403).json({ ok: false, message: "Unauthorized" });
      }
      const data = await storage.exportAllData();
      res.json({ ok: true, data });
    } catch (err: any) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.get("/api/py/health", (_req, res) => {
    res.json({ ok: true, status: "online", pythonBotHost: PYTHON_BOT_HOST });
  });
}
