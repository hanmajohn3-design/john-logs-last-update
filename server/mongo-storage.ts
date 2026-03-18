import { getCollection, getMongoDb } from "./railway_db";
import { ObjectId } from "mongodb";
import type { IStorage } from "./storage";

interface MongoDay {
  _id?: ObjectId;
  id: number;
  dayNumber: number;
  status: string;
  exercises: string[];
  category: string;
  calorieBurn?: number | null;
}

interface MongoVisitor {
  _id?: ObjectId;
  id: number;
  fingerprint: string;
  referrer: string;
  country: string | null;
  city: string | null;
  isUnique: boolean;
  visitedAt: Date;
}

interface MongoChatMemory {
  _id?: ObjectId;
  id: number;
  role: string;
  content: string;
  createdAt: Date;
}

interface MongoBrowserMemory {
  _id?: ObjectId;
  content: string;
  updatedAt: Date;
}

interface MongoReminder {
  _id?: ObjectId;
  id: number;
  message: string;
  triggerAt: Date;
  sent: boolean;
  isRecurring: boolean;
  intervalMs: number;
  createdAt: Date;
}

interface MongoSupplement {
  _id?: ObjectId;
  id: number;
  name: string;
  amount: string;
  color: string;
}

interface MongoBackupLog {
  _id?: ObjectId;
  action: string;
  timestamp: Date;
  details: string;
}

interface MongoPersonalBest {
  _id?: ObjectId;
  key: string;
  label: string;
  value: string;
  updatedAt: Date;
}

interface MongoProfileImage {
  _id?: ObjectId;
  type: string;
  data: string;
  mimeType: string;
  updatedAt: Date;
}

interface MongoQuote {
  _id?: ObjectId;
  content: string;
  updatedAt: Date;
}

interface MongoCalendarEvent {
  _id?: ObjectId;
  date: string;
  target: string;
  exercises: string[];
  notes: string;
  updatedAt: Date;
}

async function getNextId(collectionName: string): Promise<number> {
  const db = await getMongoDb();
  const counters = db.collection("counters");
  const result = await counters.findOneAndUpdate(
    { _id: collectionName as any },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  return result?.seq || 1;
}

export class MongoStorage implements IStorage {
  private mapDay(d: MongoDay) {
    return {
      id: d.id,
      dayNumber: d.dayNumber,
      status: d.status,
      exercises: d.exercises,
      category: d.category,
      calorieBurn: d.calorieBurn ?? null,
    };
  }

  async getDays() {
    const col = await getCollection<MongoDay>("days");
    const docs = await col.find({}).toArray();
    return docs.map(d => this.mapDay(d));
  }

  async getDaysByCategory(category: string) {
    const col = await getCollection<MongoDay>("days");
    const docs = await col.find({ category }).toArray();
    return docs.map(d => this.mapDay(d));
  }

  async getDay(id: number) {
    const col = await getCollection<MongoDay>("days");
    const doc = await col.findOne({ id });
    if (!doc) return undefined;
    return this.mapDay(doc);
  }

  async getDayByNumberAndCategory(dayNumber: number, category: string) {
    const col = await getCollection<MongoDay>("days");
    const doc = await col.findOne({ dayNumber, category });
    if (!doc) return undefined;
    return this.mapDay(doc);
  }

  async createDay(day: { dayNumber: number; status: string; exercises: string[]; category: string; calorieBurn?: number | null }) {
    const col = await getCollection<MongoDay>("days");
    const id = await getNextId("days");
    const newDay = { id, ...day, calorieBurn: day.calorieBurn ?? null };
    await col.insertOne(newDay as any);
    return this.mapDay(newDay as MongoDay);
  }

  async updateDay(id: number, updates: Partial<{ dayNumber: number; status: string; exercises: string[]; category: string; calorieBurn?: number | null }>) {
    const col = await getCollection<MongoDay>("days");
    await col.updateOne({ id }, { $set: updates });
    const doc = await col.findOne({ id });
    return this.mapDay(doc!);
  }

  async deleteDay(id: number) {
    const col = await getCollection<MongoDay>("days");
    await col.deleteOne({ id });
  }

  async addVisitor(fingerprint: string, referrer: string, country?: string, city?: string) {
    const col = await getCollection<MongoVisitor>("visitors");
    const existing = await col.findOne({ fingerprint });
    const isNew = !existing;
    const id = await getNextId("visitors");
    const visitor = {
      id,
      fingerprint,
      referrer,
      country: country || null,
      city: city || null,
      isUnique: isNew,
      visitedAt: new Date(),
    };
    await col.insertOne(visitor as any);
    const totalUnique = await col.countDocuments({ isUnique: true });
    return { visitor, isNew, totalUnique };
  }

  async getUniqueVisitorCount() {
    const col = await getCollection<MongoVisitor>("visitors");
    return await col.countDocuments({ isUnique: true });
  }

  async getChatMemory() {
    const col = await getCollection<MongoChatMemory>("chat_memory");
    const docs = await col.find({}).sort({ createdAt: 1 }).toArray();
    return docs.map(d => ({
      id: d.id,
      role: d.role,
      content: d.content,
      createdAt: d.createdAt,
    }));
  }

  async addChatMemory(role: string, content: string) {
    const col = await getCollection<MongoChatMemory>("chat_memory");
    const id = await getNextId("chat_memory");
    const entry = { id, role, content, createdAt: new Date() };
    await col.insertOne(entry as any);
    return entry;
  }

  async clearChatMemory() {
    const col = await getCollection<MongoChatMemory>("chat_memory");
    await col.deleteMany({});
  }

  async getBrowserMemory() {
    const col = await getCollection<MongoBrowserMemory>("browser_memory");
    const doc = await col.findOne({});
    return doc ? doc.content : null;
  }

  async saveBrowserMemory(content: string) {
    const col = await getCollection<MongoBrowserMemory>("browser_memory");
    const existing = await col.findOne({});
    if (existing) {
      await col.updateOne({ _id: existing._id }, { $set: { content, updatedAt: new Date() } });
    } else {
      await col.insertOne({ content, updatedAt: new Date() } as any);
    }
  }

  async deleteBrowserMemory() {
    const col = await getCollection<MongoBrowserMemory>("browser_memory");
    await col.deleteMany({});
  }

  async addReminder(message: string, triggerAt: Date, isRecurring: boolean = false, intervalMs: number = 0) {
    const col = await getCollection<MongoReminder>("reminders");
    const id = await getNextId("reminders");
    const reminder = { id, message, triggerAt, sent: false, isRecurring, intervalMs, createdAt: new Date() };
    await col.insertOne(reminder as any);
    return reminder;
  }

  async claimDueReminders(): Promise<any[]> {
    const col = await getCollection<MongoReminder>("reminders");
    const claimed: any[] = [];
    while (true) {
      const now = new Date();
      const doc = await col.findOneAndUpdate(
        { sent: false, triggerAt: { $lte: now } },
        { $set: { sent: true } },
        { returnDocument: "before" }
      );
      if (!doc) break;
      claimed.push({
        id: doc.id,
        message: doc.message,
        triggerAt: doc.triggerAt,
        isRecurring: doc.isRecurring || false,
        intervalMs: doc.intervalMs || 0,
      });
    }
    return claimed;
  }

  async getDueReminders() {
    const col = await getCollection<MongoReminder>("reminders");
    const now = new Date();
    const docs = await col.find({ sent: false, triggerAt: { $lte: now } }).toArray();
    return docs.map(d => ({
      id: d.id,
      message: d.message,
      triggerAt: d.triggerAt,
      sent: d.sent,
      isRecurring: d.isRecurring || false,
      intervalMs: d.intervalMs || 0,
      createdAt: d.createdAt,
    }));
  }

  async markReminderSent(id: number) {
    const col = await getCollection<MongoReminder>("reminders");
    await col.updateOne({ id }, { $set: { sent: true } });
  }

  async rescheduleRecurringReminder(id: number, nextTriggerAt: Date) {
    const col = await getCollection<MongoReminder>("reminders");
    await col.updateOne({ id }, { $set: { sent: false, triggerAt: nextTriggerAt } });
  }

  async getAllReminders() {
    const col = await getCollection<MongoReminder>("reminders");
    const docs = await col.find({ sent: false }).sort({ triggerAt: 1 }).toArray();
    return docs.map(d => ({
      id: d.id,
      message: d.message,
      triggerAt: d.triggerAt,
      sent: d.sent,
      isRecurring: d.isRecurring || false,
      intervalMs: d.intervalMs || 0,
      createdAt: d.createdAt,
    }));
  }

  async updateReminder(id: number, updates: Partial<{ message: string; triggerAt: Date; isRecurring: boolean; intervalMs: number }>) {
    const col = await getCollection<MongoReminder>("reminders");
    await col.updateOne({ id }, { $set: updates });
  }

  async getReminderById(id: number) {
    const col = await getCollection<MongoReminder>("reminders");
    const doc = await col.findOne({ id });
    if (!doc) return null;
    return { id: doc.id, message: doc.message, triggerAt: doc.triggerAt, sent: doc.sent, isRecurring: doc.isRecurring || false, intervalMs: doc.intervalMs || 0, createdAt: doc.createdAt };
  }

  async deleteReminder(id: number) {
    const col = await getCollection<MongoReminder>("reminders");
    await col.deleteOne({ id });
  }

  async getSupplements() {
    const col = await getCollection<MongoSupplement>("supplements");
    const docs = await col.find({}).sort({ id: 1 }).toArray();
    return docs.map(d => ({ id: d.id, name: d.name, amount: d.amount, color: d.color }));
  }

  async addSupplement(name: string, amount: string, color: string) {
    const col = await getCollection<MongoSupplement>("supplements");
    const id = await getNextId("supplements");
    const supplement = { id, name, amount, color };
    await col.insertOne(supplement as any);
    return supplement;
  }

  async updateSupplement(id: number, updates: Partial<{ name: string; amount: string; color: string }>) {
    const col = await getCollection<MongoSupplement>("supplements");
    await col.updateOne({ id }, { $set: updates });
    const doc = await col.findOne({ id });
    if (!doc) return null;
    return { id: doc.id, name: doc.name, amount: doc.amount, color: doc.color };
  }

  async deleteSupplement(id: number) {
    const col = await getCollection<MongoSupplement>("supplements");
    await col.deleteOne({ id });
  }

  async getSupplementByName(name: string) {
    const col = await getCollection<MongoSupplement>("supplements");
    const doc = await col.findOne({ name: { $regex: new RegExp(`^${name}$`, "i") } });
    if (!doc) return null;
    return { id: doc.id, name: doc.name, amount: doc.amount, color: doc.color };
  }

  async getPersonalBests() {
    const col = await getCollection<MongoPersonalBest>("personal_bests");
    const docs = await col.find({}).toArray();
    return docs.map(d => ({ key: d.key, label: d.label, value: d.value, updatedAt: d.updatedAt }));
  }

  async setPersonalBest(key: string, value: string) {
    const col = await getCollection<MongoPersonalBest>("personal_bests");
    const LABELS: Record<string, string> = {
      leg_press: "LEG PRESS",
      free_bar_squat: "FREE BAR SQUATS",
      smith_squat: "SMITH MACHINE SQUATS",
      bench_press: "BENCH PRESS",
      deadlift: "DEAD LIFT",
      arm_curl: "1 ARM CURL",
    };
    const label = LABELS[key] || key.toUpperCase().replace(/_/g, " ");
    const existing = await col.findOne({ key });
    if (existing) {
      await col.updateOne({ key }, { $set: { value, updatedAt: new Date() } });
    } else {
      await col.insertOne({ key, label, value, updatedAt: new Date() } as any);
    }
    return { key, label, value };
  }

  async getQuote() {
    const col = await getCollection<MongoQuote>("quote");
    const doc = await col.findOne({});
    return doc ? doc.content : "Push yourself. No one else is going to do it for you.";
  }

  async setQuote(content: string) {
    const col = await getCollection<MongoQuote>("quote");
    const existing = await col.findOne({});
    if (existing) {
      await col.updateOne({ _id: existing._id }, { $set: { content, updatedAt: new Date() } });
    } else {
      await col.insertOne({ content, updatedAt: new Date() } as any);
    }
  }

  async getProfileImages() {
    const col = await getCollection<MongoProfileImage>("profile_images");
    const docs = await col.find({}).toArray();
    const before = docs.find(d => d.type === "before");
    const now = docs.find(d => d.type === "now");
    return {
      before: before ? before.data : null,
      now: now ? now.data : null,
      beforeMime: before ? before.mimeType : null,
      nowMime: now ? now.mimeType : null,
    };
  }

  async setProfileImage(type: "before" | "now", data: string, mimeType: string) {
    const col = await getCollection<MongoProfileImage>("profile_images");
    const existing = await col.findOne({ type });
    if (existing) {
      await col.updateOne({ type }, { $set: { data, mimeType, updatedAt: new Date() } });
    } else {
      await col.insertOne({ type, data, mimeType, updatedAt: new Date() } as any);
    }
  }

  async getCalendarEvents() {
    const col = await getCollection<MongoCalendarEvent>("calendar_events");
    const docs = await col.find({}).sort({ date: 1 }).toArray();
    return docs.map(d => ({ date: d.date, target: d.target, exercises: d.exercises, notes: d.notes || "" }));
  }

  async getCalendarEventByDate(date: string) {
    const col = await getCollection<MongoCalendarEvent>("calendar_events");
    const doc = await col.findOne({ date });
    if (!doc) return null;
    return { date: doc.date, target: doc.target, exercises: doc.exercises, notes: doc.notes || "" };
  }

  async setCalendarEvent(date: string, target: string, exercises: string[], notes: string = "") {
    const col = await getCollection<MongoCalendarEvent>("calendar_events");
    const existing = await col.findOne({ date });
    if (existing) {
      await col.updateOne({ date }, { $set: { target, exercises, notes, updatedAt: new Date() } });
    } else {
      await col.insertOne({ date, target, exercises, notes, updatedAt: new Date() } as any);
    }
    return { date, target, exercises, notes };
  }

  async deleteCalendarEvent(date: string) {
    const col = await getCollection<MongoCalendarEvent>("calendar_events");
    await col.deleteOne({ date });
  }

  async getCalendarEventsByMonth(year: number, month: number) {
    const col = await getCollection<MongoCalendarEvent>("calendar_events");
    const prefix = `${year}-${String(month).padStart(2, "0")}`;
    const docs = await col.find({ date: { $regex: `^${prefix}` } }).sort({ date: 1 }).toArray();
    return docs.map(d => ({ date: d.date, target: d.target, exercises: d.exercises, notes: d.notes || "" }));
  }

  async logBackup(action: string, details: string) {
    const col = await getCollection<MongoBackupLog>("backup_logs");
    await col.insertOne({ action, timestamp: new Date(), details } as any);
  }

  async getLastBackupLog() {
    const col = await getCollection<MongoBackupLog>("backup_logs");
    const doc = await col.findOne({}, { sort: { timestamp: -1 } });
    if (!doc) return null;
    return { action: doc.action, timestamp: doc.timestamp, details: doc.details };
  }

  async exportAllData() {
    const db = await getMongoDb();
    const colNames = ["days", "visitors", "chat_memory", "browser_memory", "reminders", "backup_logs", "counters", "supplements", "personal_bests", "quote", "profile_images", "calendar_events"];
    const clean = (docs: any[]) => docs.map(d => { const { _id, ...rest } = d; return rest; });
    const result: any = { exportedAt: new Date().toISOString(), data: {} };
    for (const colName of colNames) {
      const docs = await (await db.collection(colName)).find({}).toArray();
      result.data[colName] = clean(docs);
    }
    return result;
  }

  async importAllData(rawData: any) {
    const db = await getMongoDb();
    const data = rawData?.data ? rawData.data : rawData;
    const collections = ["days", "visitors", "chat_memory", "browser_memory", "reminders", "backup_logs", "counters", "supplements", "personal_bests", "quote", "profile_images", "calendar_events"];

    for (const colName of collections) {
      const col = db.collection(colName);
      await col.deleteMany({});
      if (data[colName] && Array.isArray(data[colName]) && data[colName].length > 0) {
        const cleaned = data[colName].map((doc: any) => { const { _id, ...rest } = doc; return rest; });
        await col.insertMany(cleaned);
      }
    }
  }
}

export const mongoStorage = new MongoStorage();
