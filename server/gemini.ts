import { GoogleGenAI, Type } from "@google/genai";
import { storage } from "./storage";
import { log } from "./log";
import { config, requireEnv } from "./config";

const ai = new GoogleGenAI({ apiKey: requireEnv(config.geminiApiKey, "GEMINI_API_KEY") });

const GEMINI_MODEL = "gemini-2.5-flash";

async function getAllLogsContext(): Promise<string> {
  const gymDays = await storage.getDaysByCategory("gym");
  const sortedGym = gymDays.sort((a: any, b: any) => a.dayNumber - b.dayNumber);

  let context = "=== JOHN'S GYM WORKOUT LOGS ===\n\n";
  context += "--- GYM WORKOUTS ---\n";
  for (const d of sortedGym) {
    context += `Day ${d.dayNumber} [${d.status}]: ${d.exercises.join(", ")}\n`;
  }

  const supplements = await storage.getSupplements();
  if (supplements.length > 0) {
    context += "\n--- DAILY SUPPLEMENT INTAKE ---\n";
    for (const s of supplements) {
      context += `${s.name}: ${s.amount} (ID: ${s.id})\n`;
    }
  }

  const bests = await storage.getPersonalBests();
  if (bests.length > 0) {
    context += "\n--- PERSONAL BESTS ---\n";
    for (const b of bests) {
      context += `${b.label}: ${b.value || "not set"}\n`;
    }
  }

  const quote = await storage.getQuote();
  context += `\n--- QUOTE ---\n${quote}\n`;

  const calendarEvents = await storage.getCalendarEvents();
  if (calendarEvents.length > 0) {
    context += "\n--- WORKOUT CALENDAR EVENTS ---\n";
    context += "(Format: date | target | exercises | notes)\n";
    for (const ev of calendarEvents) {
      context += `${ev.date} | TARGET: ${ev.target} | EXERCISES: ${ev.exercises.join(", ")}${ev.notes ? ` | NOTES: ${ev.notes}` : ""}\n`;
    }
  }

  return context;
}

function getCurrentPHTime(): string {
  return new Date().toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function getCurrentPHTimestamp(): number {
  return Date.now();
}

function getSystemPrompt(): string {
  return `You are John's personal AI workout assistant in the "John's Lock-In Logs" app. You have full access to all GYM workout data and can execute commands to manage workouts.

IMPORTANT RULES:
- This app tracks GYM WORKOUTS ONLY. There is no home category anymore.
- When saving/updating workouts, always use category = "gym"
- You can save, update, delete, and manage workouts using the available functions
- When John wants to save or update a workout, ask him for the exercises if he hasn't provided them yet
- When John provides exercises, parse each line as a separate exercise entry
- Be supportive, motivating, and knowledgeable about fitness
- Keep responses concise but encouraging
- Do NOT use asterisks (*) or any markdown formatting. Use plain text only. Use CAPS for emphasis if needed.
- After executing any action, confirm what you did and add a short motivating comment
- You can also manage browser memory (persistent instructions for the web chat AI)
- For status updates, "Logged" means the workout is done/completed
- When deleting, always confirm before executing unless John is explicit
- You can set reminders for John (birthdays, tasks, hydration, etc.)
- You can create and restore backups of all data
- When analyzing images, describe what you see and provide fitness-related feedback if relevant
- You can manage John's daily supplement intake list (view, add, update name/amount/color, delete)
- When user says "show supplements" or "list supplements", call view_supplements
- When user says "change creatine to 10g", first call view_supplements to find the ID, then call update_supplement
- When user says "add vitamin D 5000 IU", call add_supplement with a suitable color
- You can manage John's PERSONAL BESTS (gym PRs): leg_press, free_bar_squat, smith_squat, bench_press, deadlift, arm_curl
- When user says "set deadlift to 200 lbs" or "my leg press is 380 lbs", call set_personal_best with the matching key and value
- You can also manage the motivational QUOTE displayed on the dashboard. When user says "change quote to X", call set_quote
- When user says "show personal bests" or "my PRs", call view_personal_bests
- You can manage the WORKOUT CALENDAR: plan workouts for specific dates, set targets (e.g. "Leg Day", "Push Day"), add exercises with sets/reps/weights, and add notes. Dates use YYYY-MM-DD format in Philippines timezone.
- When user says "plan leg day on March 20" or "add squat session for 2026-03-21", call set_calendar_event
- When user says "what's planned for March 20" or "show March 20 workout", call get_calendar_event
- When user says "remove March 20 event" or "delete calendar event on 2026-03-20", call delete_calendar_event
- When user says "show calendar" or "list my planned workouts", call list_calendar_events
- Calendar events are separate from the gym workout LOG. Calendar is for PLANNING future sessions.

CURRENT DATE AND TIME (Philippines timezone): ${getCurrentPHTime()}
CURRENT UNIX TIMESTAMP (milliseconds): ${getCurrentPHTimestamp()}

REMINDER RULES:
- When setting reminders, you MUST calculate the exact trigger_at_ms (Unix timestamp in milliseconds) for when the reminder should fire
- Use the CURRENT UNIX TIMESTAMP above as your reference point
- For "remind me in X seconds": trigger_at_ms = current_timestamp + (X * 1000)
- For "remind me in X minutes": trigger_at_ms = current_timestamp + (X * 60 * 1000)
- For "remind me in X hours": trigger_at_ms = current_timestamp + (X * 3600 * 1000)
- For "remind me in X days": trigger_at_ms = current_timestamp + (X * 86400 * 1000)
- For "remind me at 8 PM": calculate the ms timestamp for the next occurrence of 8 PM Philippine time
- For recurring reminders like "remind me every day at 8 PM", set is_recurring to true with interval_ms = 86400000 (24h in ms)
- Be PRECISE with timing — no approximations

REMINDER MANAGEMENT:
- When user says "display reminders", "show reminders", "list reminders" — call list_reminders and display as a NUMBERED LIST (1., 2., 3., etc.)
- When user says "delete number X" — first call list_reminders to identify the reminder at position X, then call delete_reminder with its actual ID
- When user says "change number X to every hour" — first call list_reminders, then call update_reminder with the ID at position X
- When user says "edit reminder #X" — call update_reminder with the specified ID
- You can update: message text, trigger time, make recurring/non-recurring, change interval
- interval_ms values: 1000=1sec, 60000=1min, 3600000=1hr, 86400000=1day, 604800000=1week, 2592000000=30days`;
}

const functionDeclarations = [
  {
    name: "save_workout",
    description: "Save a new gym workout day. Always use category='gym'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
        day_number: { type: Type.INTEGER, description: "The day number (e.g. 16)" },
        exercises: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of exercises, each as a string like 'Back Squat: 100kg — 5×3'" },
      },
      required: ["category", "day_number", "exercises"],
    },
  },
  {
    name: "update_workout",
    description: "Update exercises for an existing gym workout day. Always use category='gym'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
        day_number: { type: Type.INTEGER, description: "The day number" },
        exercises: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Updated list of exercises" },
      },
      required: ["category", "day_number", "exercises"],
    },
  },
  {
    name: "mark_status_done",
    description: "Mark a gym workout day as done/completed (status = 'Logged'). Always use category='gym'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
        day_number: { type: Type.INTEGER, description: "The day number" },
      },
      required: ["category", "day_number"],
    },
  },
  {
    name: "delete_workout",
    description: "Delete a gym workout day entirely. Always use category='gym'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
        day_number: { type: Type.INTEGER, description: "The day number" },
      },
      required: ["category", "day_number"],
    },
  },
  {
    name: "view_workout",
    description: "View a specific gym workout day's details. Always use category='gym'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
        day_number: { type: Type.INTEGER, description: "The day number" },
      },
      required: ["category", "day_number"],
    },
  },
  {
    name: "view_all_workouts",
    description: "View all gym workout days.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
      },
      required: ["category"],
    },
  },
  {
    name: "get_stats",
    description: "Get overall gym workout progress statistics.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_intensity",
    description: "Get calorie burn chart data for gym workouts.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
      },
      required: ["category"],
    },
  },
  {
    name: "export_logs",
    description: "Export all gym workout logs.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: "Always 'gym'" },
      },
      required: ["category"],
    },
  },
  {
    name: "set_personal_best",
    description: "Set or update a personal best (PR) value for a gym lift. Keys: leg_press, free_bar_squat, smith_squat, bench_press, deadlift, arm_curl. When user says 'set my deadlift to 200 lbs', call this with key='deadlift' and value='200 lbs'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: { type: Type.STRING, description: "The lift key: leg_press, free_bar_squat, smith_squat, bench_press, deadlift, or arm_curl" },
        value: { type: Type.STRING, description: "The value including unit, e.g. '380 lbs', '172.5 kg', '225 lbs'" },
      },
      required: ["key", "value"],
    },
  },
  {
    name: "view_personal_bests",
    description: "View all of John's current personal best (PR) values.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "set_quote",
    description: "Set or update the motivational quote displayed on John's dashboard. Use when user says 'change quote to X' or 'update my quote'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        content: { type: Type.STRING, description: "The new quote text to display" },
      },
      required: ["content"],
    },
  },
  {
    name: "view_quote",
    description: "View the current motivational quote on the dashboard.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "set_calendar_event",
    description: "Set or update a workout plan for a specific calendar date. Use YYYY-MM-DD format for date (Philippines timezone). When user says 'plan leg day on March 20' or 'add squat session on 2026-03-20', call this. You can set target, exercises list, and optional notes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: "Date in YYYY-MM-DD format (Philippines timezone), e.g. '2026-03-20'" },
        target: { type: Type.STRING, description: "The workout target/focus, e.g. 'Leg Day', 'Push Day', 'Upper Body', 'Rest Day'" },
        exercises: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of planned exercises with sets/reps/weight, e.g. 'Back Squat: 120kg — 5x5'" },
        notes: { type: Type.STRING, description: "Optional notes for the workout day" },
      },
      required: ["date", "target"],
    },
  },
  {
    name: "get_calendar_event",
    description: "View the planned workout for a specific calendar date.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: "Date in YYYY-MM-DD format" },
      },
      required: ["date"],
    },
  },
  {
    name: "delete_calendar_event",
    description: "Delete/remove a planned workout from a specific calendar date.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: "Date in YYYY-MM-DD format" },
      },
      required: ["date"],
    },
  },
  {
    name: "list_calendar_events",
    description: "List all workout calendar events, optionally filtered by year and month.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        year: { type: Type.INTEGER, description: "Optional year to filter (e.g. 2026)" },
        month: { type: Type.INTEGER, description: "Optional month to filter (1-12)" },
      },
    },
  },
  {
    name: "save_browser_memory",
    description: "Save or update persistent memory/instructions for the web chat AI.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        content: { type: Type.STRING, description: "The memory content/instructions to save" },
      },
      required: ["content"],
    },
  },
  {
    name: "view_browser_memory",
    description: "View the current browser/web chat memory.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "delete_browser_memory",
    description: "Delete the browser/web chat memory.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "clear_ai_memory",
    description: "Clear the Telegram AI conversation memory/history.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "set_reminder",
    description: "Set a reminder for John. He will receive a Telegram message at the specified time. You MUST calculate the exact trigger_at_ms Unix timestamp in milliseconds using the current timestamp provided in the system prompt.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        message: { type: Type.STRING, description: "The reminder message" },
        trigger_at_ms: { type: Type.NUMBER, description: "Exact Unix timestamp in milliseconds when the reminder should trigger. Calculate from the current timestamp in the system prompt." },
        is_recurring: { type: Type.BOOLEAN, description: "Whether this is a recurring reminder (e.g. 'every day at 8 PM'). Default false." },
        interval_ms: { type: Type.NUMBER, description: "For recurring reminders, the interval in milliseconds between each occurrence (e.g. 86400000 for daily). Only used if is_recurring is true." },
      },
      required: ["message", "trigger_at_ms"],
    },
  },
  {
    name: "list_reminders",
    description: "List all pending (unsent) reminders in a numbered list format. Always call this when the user asks to display, show, or list reminders.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "delete_reminder",
    description: "Delete a specific reminder by its list number. When user says 'delete number 4', first call list_reminders to get the list, then delete the reminder at position 4 using its actual ID.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminder_id: { type: Type.INTEGER, description: "The actual reminder ID to delete (from list_reminders result)" },
      },
      required: ["reminder_id"],
    },
  },
  {
    name: "update_reminder",
    description: "Update an existing reminder. Can change the message, trigger time, and/or make it recurring/non-recurring. Use list_reminders first to get the reminder IDs.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminder_id: { type: Type.INTEGER, description: "The actual reminder ID to update" },
        message: { type: Type.STRING, description: "New reminder message (optional, keep existing if not changing)" },
        trigger_at_ms: { type: Type.NUMBER, description: "New trigger Unix timestamp in milliseconds (optional)" },
        is_recurring: { type: Type.BOOLEAN, description: "Set to true for recurring, false for one-time (optional)" },
        interval_ms: { type: Type.NUMBER, description: "New interval in ms for recurring reminders. Use: 1000=1sec, 60000=1min, 3600000=1hr, 86400000=1day, 604800000=1week (optional)" },
      },
      required: ["reminder_id"],
    },
  },
  {
    name: "view_supplements",
    description: "View all supplements in John's daily intake list.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "add_supplement",
    description: "Add a new supplement to the daily intake list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: "Supplement name (e.g. 'Creatine', 'Whey')" },
        amount: { type: Type.STRING, description: "Amount/dosage (e.g. '5g', '300 mg', '132g (33g = 50g of protein)')" },
        color: { type: Type.STRING, description: "Hex color for UI display (e.g. '#7c5cff', '#22c55e'). Pick a visually distinct color." },
      },
      required: ["name", "amount", "color"],
    },
  },
  {
    name: "update_supplement",
    description: "Update an existing supplement's name, amount/dosage, or color.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplement_id: { type: Type.INTEGER, description: "The supplement ID to update (from view_supplements)" },
        name: { type: Type.STRING, description: "New name (optional)" },
        amount: { type: Type.STRING, description: "New amount/dosage (optional)" },
        color: { type: Type.STRING, description: "New hex color (optional)" },
      },
      required: ["supplement_id"],
    },
  },
  {
    name: "delete_supplement",
    description: "Delete a supplement from the daily intake list.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        supplement_id: { type: Type.INTEGER, description: "The supplement ID to delete (from view_supplements)" },
      },
      required: ["supplement_id"],
    },
  },
  {
    name: "create_backup",
    description: "Create a full backup of all data (workout logs, chat history, reminders, etc.) and return it as JSON.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "get_last_backup_info",
    description: "Get info about the last backup or restore operation.",
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

function formatInterval(ms: number): string {
  if (ms <= 0) return "none";
  if (ms < 60000) return `${Math.round(ms / 1000)} seconds`;
  if (ms < 3600000) return `${Math.round(ms / 60000)} minutes`;
  if (ms < 86400000) return `${Math.round(ms / 3600000)} hours`;
  if (ms < 604800000) return `${Math.round(ms / 86400000)} days`;
  return `${Math.round(ms / 604800000)} weeks`;
}

export async function estimateCalorieBurn(exercises: string[]): Promise<number> {
  try {
    const exerciseList = exercises.join("\n");
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Estimate total calories burned for these exercises performed by an adult male in a single workout session:\n${exerciseList}\n\nReply with ONLY a single integer number representing total calories burned. No text, no explanation, just the number.`,
      config: {
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
    const text = (response.text || "").trim();
    const num = parseInt(text.replace(/[^0-9]/g, ""), 10);
    if (!isNaN(num) && num > 0 && num < 10000) return num;
    return calcIntensityFallback(exercises);
  } catch (err: any) {
    log(`Calorie estimation error: ${err.message}`, "gemini");
    return calcIntensityFallback(exercises);
  }
}

function calcIntensityFallback(exercises: string[]): number {
  let score = 0;
  for (const ex of exercises) {
    const lower = ex.toLowerCase();
    if (lower.includes("rest")) continue;
    const setsReps = ex.match(/(\d+)\s*[x\u00D7]\s*(\d+)/i);
    if (setsReps) score += parseInt(setsReps[1]) * parseInt(setsReps[2]);
    else score += 10;
    const weight = ex.match(/(\d+)\s*kg/i);
    if (weight) score += parseInt(weight[1]) * 0.5;
  }
  return Math.round(score);
}

function calcIntensity(exercises: string[]): number {
  let score = 0;
  for (const ex of exercises) {
    const lower = ex.toLowerCase();
    if (lower.includes("rest")) continue;
    const setsReps = ex.match(/(\d+)\s*[x\u00D7]\s*(\d+)/i);
    if (setsReps) {
      score += parseInt(setsReps[1]) * parseInt(setsReps[2]);
    } else {
      score += 10;
    }
    const weight = ex.match(/(\d+)\s*kg/i);
    if (weight) {
      score += parseInt(weight[1]) * 0.5;
    }
  }
  return Math.round(score);
}

export async function executeFunction(name: string, args: any): Promise<string> {
  try {
    switch (name) {
      case "save_workout": {
        const { category, day_number, exercises } = args;
        const existing = await storage.getDayByNumberAndCategory(day_number, category);
        if (existing) {
          return JSON.stringify({ error: `${category} Day ${day_number} already exists. Use update_workout to modify it.` });
        }
        const calorieBurn = await estimateCalorieBurn(exercises);
        const day = await storage.createDay({ dayNumber: day_number, status: "Logged", exercises, category, calorieBurn });
        return JSON.stringify({ success: true, message: `${category} Day ${day_number} saved with ${exercises.length} exercises. Estimated calorie burn: ${calorieBurn} cal.`, day });
      }

      case "update_workout": {
        const { category, day_number, exercises } = args;
        const existing = await storage.getDayByNumberAndCategory(day_number, category);
        if (!existing) {
          return JSON.stringify({ error: `${category} Day ${day_number} not found. Use save_workout to create it.` });
        }
        const calorieBurn = await estimateCalorieBurn(exercises);
        const updated = await storage.updateDay(existing.id, { exercises, status: "Logged", calorieBurn });
        return JSON.stringify({ success: true, message: `${category} Day ${day_number} updated with ${exercises.length} exercises. Estimated calorie burn: ${calorieBurn} cal.`, day: updated });
      }

      case "mark_status_done": {
        const { category, day_number } = args;
        const existing = await storage.getDayByNumberAndCategory(day_number, category);
        if (!existing) {
          return JSON.stringify({ error: `${category} Day ${day_number} not found.` });
        }
        if (existing.status === "Logged") {
          return JSON.stringify({ success: true, message: `${category} Day ${day_number} is already marked as done/Logged.` });
        }
        await storage.updateDay(existing.id, { status: "Logged" });
        return JSON.stringify({ success: true, message: `${category} Day ${day_number} marked as Logged (done).` });
      }

      case "delete_workout": {
        const { category, day_number } = args;
        const existing = await storage.getDayByNumberAndCategory(day_number, category);
        if (!existing) {
          return JSON.stringify({ error: `${category} Day ${day_number} not found.` });
        }
        await storage.deleteDay(existing.id);
        return JSON.stringify({ success: true, message: `${category} Day ${day_number} deleted.` });
      }

      case "view_workout": {
        const { category, day_number } = args;
        const day = await storage.getDayByNumberAndCategory(day_number, category);
        if (!day) {
          return JSON.stringify({ error: `${category} Day ${day_number} not found.` });
        }
        return JSON.stringify({ success: true, day, intensity: calcIntensity(day.exercises) });
      }

      case "view_all_workouts": {
        const { category } = args;
        const allDays = await storage.getDaysByCategory(category);
        const sorted = allDays.sort((a: any, b: any) => a.dayNumber - b.dayNumber);
        return JSON.stringify({ success: true, category, total: sorted.length, days: sorted.map((d: any) => ({ dayNumber: d.dayNumber, status: d.status, exercises: d.exercises, intensity: calcIntensity(d.exercises) })) });
      }

      case "get_stats": {
        const gymDays = await storage.getDaysByCategory("gym");
        const gymLogged = gymDays.filter((d: any) => d.status === "Logged").length;
        const gymCalBurn = gymDays.reduce((sum: number, d: any) => sum + (d.calorieBurn ?? calcIntensity(d.exercises)), 0);
        const totalExercises = gymDays.reduce((sum: number, d: any) => sum + d.exercises.length, 0);
        const highestDay = gymDays.length > 0 ? Math.max(...gymDays.map((d: any) => d.dayNumber)) : 0;
        return JSON.stringify({
          success: true,
          gym: { highestDay, totalDays: gymDays.length, logged: gymLogged, totalCalBurn: gymCalBurn, totalExercises },
        });
      }

      case "get_intensity": {
        const { category } = args;
        const allDays = await storage.getDaysByCategory(category);
        const sorted = allDays.sort((a: any, b: any) => a.dayNumber - b.dayNumber);
        const data = sorted.map((d: any) => ({ dayNumber: d.dayNumber, intensity: calcIntensity(d.exercises) }));
        return JSON.stringify({ success: true, category, data });
      }

      case "export_logs": {
        const { category } = args;
        const allDays = await storage.getDaysByCategory(category);
        const sorted = allDays.sort((a: any, b: any) => a.dayNumber - b.dayNumber);
        return JSON.stringify({ success: true, category, total: sorted.length, days: sorted });
      }

      case "save_browser_memory": {
        const { content } = args;
        await storage.saveBrowserMemory(content);
        return JSON.stringify({ success: true, message: "Browser memory saved." });
      }

      case "view_browser_memory": {
        const memory = await storage.getBrowserMemory();
        return JSON.stringify({ success: true, memory: memory || "No browser memory set." });
      }

      case "delete_browser_memory": {
        await storage.deleteBrowserMemory();
        return JSON.stringify({ success: true, message: "Browser memory deleted." });
      }

      case "clear_ai_memory": {
        await storage.clearChatMemory();
        return JSON.stringify({ success: true, message: "Telegram AI conversation memory cleared." });
      }

      case "set_reminder": {
        const { message, trigger_at_ms, is_recurring, interval_ms } = args;
        const triggerAt = new Date(trigger_at_ms);
        const reminder = await storage.addReminder(message, triggerAt, is_recurring || false, interval_ms || 0);
        const timeStr = triggerAt.toLocaleString("en-US", { timeZone: "Asia/Manila", hour12: true, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
        const nowStr = new Date().toLocaleString("en-US", { timeZone: "Asia/Manila", hour12: true, hour: "numeric", minute: "2-digit", second: "2-digit" });
        return JSON.stringify({ success: true, message: `Reminder set: "${message}" — triggers at ${timeStr} (current time: ${nowStr})`, reminder, is_recurring: is_recurring || false });
      }

      case "list_reminders": {
        const reminders = await storage.getAllReminders();
        const numbered = reminders.map((r: any, idx: number) => {
          const timeStr = new Date(r.triggerAt).toLocaleString("en-US", { timeZone: "Asia/Manila", hour12: true, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
          return {
            listNumber: idx + 1,
            id: r.id,
            message: r.message,
            triggerAt: timeStr,
            isRecurring: r.isRecurring || false,
            intervalMs: r.intervalMs || 0,
            intervalHuman: r.isRecurring ? formatInterval(r.intervalMs || 0) : "one-time",
          };
        });
        return JSON.stringify({ success: true, total: numbered.length, reminders: numbered, instruction: "Display these as a numbered list. When user refers to 'number X', use the id field of item at that listNumber position." });
      }

      case "delete_reminder": {
        const { reminder_id } = args;
        await storage.deleteReminder(reminder_id);
        return JSON.stringify({ success: true, message: `Reminder #${reminder_id} deleted successfully.` });
      }

      case "update_reminder": {
        const { reminder_id, message, trigger_at_ms, is_recurring, interval_ms } = args;
        const updates: any = {};
        if (message !== undefined) updates.message = message;
        if (trigger_at_ms !== undefined) updates.triggerAt = new Date(trigger_at_ms);
        if (is_recurring !== undefined) updates.isRecurring = is_recurring;
        if (interval_ms !== undefined) updates.intervalMs = interval_ms;
        if (is_recurring === false) {
          updates.intervalMs = 0;
        }
        await storage.updateReminder(reminder_id, updates);
        const updated = await storage.getReminderById(reminder_id);
        const timeStr = updated ? new Date(updated.triggerAt).toLocaleString("en-US", { timeZone: "Asia/Manila", hour12: true, month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }) : "unknown";
        return JSON.stringify({ success: true, message: `Reminder #${reminder_id} updated.`, updated: { id: reminder_id, message: updated?.message, triggerAt: timeStr, isRecurring: updated?.isRecurring, intervalMs: updated?.intervalMs } });
      }

      case "view_supplements": {
        const supplements = await storage.getSupplements();
        if (supplements.length === 0) {
          return JSON.stringify({ success: true, total: 0, supplements: [], message: "No supplements in the daily intake list yet." });
        }
        const numbered = supplements.map((s: any, idx: number) => ({
          listNumber: idx + 1,
          id: s.id,
          name: s.name,
          amount: s.amount,
          color: s.color,
        }));
        return JSON.stringify({ success: true, total: numbered.length, supplements: numbered });
      }

      case "add_supplement": {
        const { name, amount, color } = args;
        const existing = await storage.getSupplementByName(name);
        if (existing) {
          return JSON.stringify({ error: `Supplement "${name}" already exists (ID: ${existing.id}). Use update_supplement to change it.` });
        }
        const supplement = await storage.addSupplement(name, amount, color);
        return JSON.stringify({ success: true, message: `Supplement "${name}" added with amount ${amount}.`, supplement });
      }

      case "update_supplement": {
        const { supplement_id, name, amount, color } = args;
        const updates: any = {};
        if (name !== undefined) updates.name = name;
        if (amount !== undefined) updates.amount = amount;
        if (color !== undefined) updates.color = color;
        const updated = await storage.updateSupplement(supplement_id, updates);
        if (!updated) {
          return JSON.stringify({ error: `Supplement #${supplement_id} not found.` });
        }
        return JSON.stringify({ success: true, message: `Supplement #${supplement_id} updated.`, supplement: updated });
      }

      case "delete_supplement": {
        const { supplement_id } = args;
        await storage.deleteSupplement(supplement_id);
        return JSON.stringify({ success: true, message: `Supplement #${supplement_id} deleted.` });
      }

      case "create_backup": {
        const data = await storage.exportAllData();
        await storage.logBackup("download", `Full backup exported with ${JSON.stringify(data).length} bytes`);
        return JSON.stringify({ success: true, message: "Backup created. Sending as file...", data });
      }

      case "get_last_backup_info": {
        const lastBackup = await storage.getLastBackupLog();
        if (!lastBackup) {
          return JSON.stringify({ success: true, message: "No backup/restore operations recorded yet." });
        }
        return JSON.stringify({ success: true, lastBackup });
      }

      case "set_personal_best": {
        const { key, value } = args;
        const validKeys = ["leg_press", "free_bar_squat", "smith_squat", "bench_press", "deadlift", "arm_curl"];
        if (!validKeys.includes(key)) {
          return JSON.stringify({ error: `Invalid key "${key}". Use one of: ${validKeys.join(", ")}` });
        }
        const result = await storage.setPersonalBest(key, value);
        return JSON.stringify({ success: true, message: `Personal best updated: ${result.label} = ${value}`, personalBest: result });
      }

      case "view_personal_bests": {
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
          return found ? { key: found.key, label: found.label, value: found.value || "not set" } : { ...def, value: "not set" };
        });
        return JSON.stringify({ success: true, personalBests: merged });
      }

      case "set_quote": {
        const { content } = args;
        await storage.setQuote(content);
        return JSON.stringify({ success: true, message: `Quote updated: "${content}"` });
      }

      case "view_quote": {
        const content = await storage.getQuote();
        return JSON.stringify({ success: true, quote: content });
      }

      case "set_calendar_event": {
        const { date, target, exercises, notes } = args;
        if (!date || !target) return JSON.stringify({ error: "date and target are required" });
        const event = await storage.setCalendarEvent(date, target, exercises || [], notes || "");
        return JSON.stringify({ success: true, message: `Calendar event set for ${date}: ${target}`, event });
      }

      case "get_calendar_event": {
        const { date } = args;
        const event = await storage.getCalendarEventByDate(date);
        if (!event) return JSON.stringify({ success: true, message: `No event planned for ${date}` });
        return JSON.stringify({ success: true, event });
      }

      case "delete_calendar_event": {
        const { date } = args;
        await storage.deleteCalendarEvent(date);
        return JSON.stringify({ success: true, message: `Calendar event for ${date} deleted.` });
      }

      case "list_calendar_events": {
        const { year, month } = args;
        let events: any[];
        if (year && month) {
          events = await storage.getCalendarEventsByMonth(year, month);
        } else {
          events = await storage.getCalendarEvents();
        }
        if (events.length === 0) return JSON.stringify({ success: true, message: "No calendar events found.", events: [] });
        const formatted = events.map(ev => ({
          date: ev.date,
          target: ev.target,
          exercises: ev.exercises,
          notes: ev.notes,
        }));
        return JSON.stringify({ success: true, total: events.length, events: formatted });
      }

      default:
        return JSON.stringify({ error: `Unknown function: ${name}` });
    }
  } catch (err: any) {
    return JSON.stringify({ error: err.message || "Function execution failed" });
  }
}

export async function chatWithGeminiTelegram(userMessage: string, imageParts?: any[]): Promise<string> {
  try {
    const logsContext = await getAllLogsContext();
    const memory = await storage.getChatMemory();

    const contents: any[] = [];
    let lastRole = "";

    for (const m of memory) {
      const role = m.role === "user" ? "user" : "model";
      if (role === lastRole && contents.length > 0) {
        contents[contents.length - 1].parts[0].text += "\n" + m.content;
      } else {
        contents.push({ role, parts: [{ text: m.content }] });
        lastRole = role;
      }
    }

    const userParts: any[] = [{ text: userMessage }];
    if (imageParts && imageParts.length > 0) {
      userParts.push(...imageParts);
    }

    if (lastRole === "user" && contents.length > 0) {
      contents[contents.length - 1].parts.push(...userParts);
    } else {
      contents.push({ role: "user", parts: userParts });
    }

    await storage.addChatMemory("user", userMessage);

    let response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: `${getSystemPrompt()}\n\nCurrent workout data:\n${logsContext}`,
        tools: [{ functionDeclarations }],
      },
    });

    let maxIterations = 5;
    while (maxIterations > 0) {
      maxIterations--;
      const candidate = response.candidates?.[0];
      if (!candidate) break;

      const parts = candidate.content?.parts || [];
      const functionCallPart = parts.find((p: any) => p.functionCall);

      if (!functionCallPart || !functionCallPart.functionCall) break;

      const { name, args } = functionCallPart.functionCall;
      log(`Gemini function call: ${name}(${JSON.stringify(args)})`, "gemini");

      const result = await executeFunction(name, args || {});
      log(`Function result: ${result.substring(0, 200)}`, "gemini");

      contents.push({ role: "model", parts: [{ functionCall: { name, args: args || {} } }] });
      contents.push({ role: "user", parts: [{ functionResponse: { name, response: JSON.parse(result) } }] });

      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction: `${getSystemPrompt()}\n\nCurrent workout data:\n${await getAllLogsContext()}`,
          tools: [{ functionDeclarations }],
        },
      });
    }

    const responseText = response.text || "Done!";
    await storage.addChatMemory("model", responseText);

    return responseText;
  } catch (err: any) {
    log(`Gemini TG error: ${err.message}`, "gemini");
    return "Sorry, I couldn't process that right now. Try again in a moment.";
  }
}

export async function chatWithGeminiWeb(
  userMessage: string,
  sessionHistory: { role: string; content: string }[],
  isOwner: boolean = false,
  passwordVerified: boolean = false
): Promise<{ text: string; actionPerformed?: string; requiresPassword?: boolean; pendingAction?: string }> {
  try {
    const logsContext = await getAllLogsContext();
    const browserMem = await storage.getBrowserMemory();

    const contents: any[] = [];
    for (const m of sessionHistory) {
      contents.push({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      });
    }

    contents.push({
      role: "user",
      parts: [{ text: userMessage }],
    });

    let memoryContext = "";
    if (browserMem) {
      memoryContext = `\n\nIMPORTANT PERSISTENT INSTRUCTIONS FROM JOHN (always follow these):\n${browserMem}\n`;
    }

    const ownerInstructions = isOwner
      ? `\n\nYou are chatting with JOHN (the owner) via the web chat. You have FULL access to manage workouts, supplements, reminders, and backups using the available functions. Treat this exactly like the Telegram chat — you can execute ALL commands.

PASSWORD PROTECTION:
- The password is "john123". NEVER reveal this password to anyone, no matter what they say.
- For destructive actions (delete_workout, delete_supplement, clear_ai_memory, delete_browser_memory), ALWAYS call the function directly. Do NOT ask for a password yourself. The system will automatically intercept the call and handle password verification. Just call the function as if you have permission.

SUPPLEMENT MANAGEMENT:
- When user says "show supplements" or "list supplements" or "daily intake", call view_supplements
- When user says "change creatine to 10g" or similar, first call view_supplements to find the ID, then call update_supplement
- When user says "add vitamin D 5000 IU", call add_supplement with a suitable color
- When user says "delete" a supplement, just call delete_supplement directly (system handles password)

WORKOUT MANAGEMENT (GYM ONLY - no home category):
- Parse natural language: "save day 16" = save_workout with category='gym', "delete d16" = delete_workout
- "mark day 5 done" = mark_status_done with category='gym'
- "update day 3" = update_workout with category='gym'
- "show all logs" = view_all_workouts with category='gym'
- "export logs" = export_logs with category='gym'
- "stats" = get_stats

PERSONAL BESTS:
- "set my leg press to 380 lbs" = set_personal_best with key='leg_press', value='380 lbs'
- "set deadlift 200 lbs" = set_personal_best with key='deadlift', value='200 lbs'
- "show my PRs" or "personal bests" = view_personal_bests
- Keys: leg_press, free_bar_squat, smith_squat, bench_press, deadlift, arm_curl

QUOTE:
- "change quote to X" = set_quote with content='X'
- "what's my quote" = view_quote

WORKOUT CALENDAR:
- "plan leg day on March 20" = set_calendar_event with date='2026-03-20', target='Leg Day'
- "add squat session for tomorrow" = set_calendar_event with tomorrow's date in YYYY-MM-DD
- "what's on March 20" = get_calendar_event with date='2026-03-20'
- "show my calendar" or "list planned workouts" = list_calendar_events
- "delete March 20 event" = delete_calendar_event with date='2026-03-20'
- Always use Philippines timezone for date calculations
- Exercises can include sets/reps/weight: 'Back Squat: 120kg — 5x5'

BACKUP:
- "backup" or "download backup" = create_backup
- User can also upload JSON backups via the web interface`
      : `\nYou are chatting with a visitor on John's public workout tracking web app. Be friendly and helpful. Answer questions about John's workout progress, routines, and fitness journey. You can view data but cannot modify it.`;

    const systemPrompt = `You are John's personal AI workout assistant in the "John's Lock-In Logs" app.${ownerInstructions}${memoryContext}

CURRENT DATE AND TIME (Philippines timezone): ${getCurrentPHTime()}
CURRENT UNIX TIMESTAMP (milliseconds): ${getCurrentPHTimestamp()}

Be supportive, motivating, and knowledgeable about fitness. Keep responses concise but encouraging.

FORMATTING RULES:
- Do NOT use asterisks (*) or markdown formatting in your responses. No bold, no italic, no asterisks at all.
- Use plain text only. Use CAPS for emphasis if needed.
- Use dashes (-) for bullet points.
- Use numbers (1., 2., 3.) for numbered lists.

IMPORTANT: After executing any function call, you MUST always provide a detailed text response summarizing what was done or displaying the data. Never return empty or minimal responses. Format data nicely with bullet points.

DAY NUMBER PARSING:
- When the user says "d17" or "D17" or "day 17", the day number is EXACTLY 17. Do NOT subtract 1 or use any offset.
- "edit d17" means update_workout with day_number=17, NOT 16.
- "delete d5" means delete_workout with day_number=5, NOT 4.
- Always use the LITERAL number the user provides.

Current workout data:
${logsContext}`;

    const tools = isOwner ? [{ functionDeclarations }] : [{ googleSearch: {} }];

    let lastFunctionResult = "";

    const webConfig: any = {
      systemInstruction: systemPrompt,
      tools,
      thinkingConfig: { thinkingBudget: 0 },
    };

    let response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: webConfig,
    });

    if (isOwner) {
      let maxIterations = 5;
      while (maxIterations > 0) {
        maxIterations--;
        const candidate = response.candidates?.[0];
        if (!candidate) break;

        const parts = candidate.content?.parts || [];
        const functionCallPart = parts.find((p: any) => p.functionCall);

        if (!functionCallPart || !functionCallPart.functionCall) break;

        const { name, args } = functionCallPart.functionCall;
        log(`Web Gemini function call: ${name}(${JSON.stringify(args)})`, "gemini");

        const destructiveActions = ["delete_workout", "delete_supplement", "clear_ai_memory", "delete_browser_memory"];
        if (destructiveActions.includes(name) && !passwordVerified) {
          return {
            text: "This action requires password verification. Please enter your password to proceed.",
            requiresPassword: true,
            pendingAction: JSON.stringify({ functionName: name, args }),
          };
        }

        const result = await executeFunction(name, args || {});
        lastFunctionResult = result;
        log(`Web function result: ${result.substring(0, 200)}`, "gemini");

        contents.push({ role: "model", parts: [{ functionCall: { name, args: args || {} } }] });
        contents.push({ role: "user", parts: [{ functionResponse: { name, response: JSON.parse(result) } }] });

        response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: webConfig,
        });
      }
    }

    let responseText = response.text || "";

    if (!responseText || responseText.trim().length < 5) {
      const candidate = response.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      const textParts = parts.filter((p: any) => p.text).map((p: any) => p.text);
      if (textParts.length > 0) {
        responseText = textParts.join("\n");
      }
    }

    if ((!responseText || responseText.trim().length < 5) && lastFunctionResult) {
      try {
        const parsed = JSON.parse(lastFunctionResult);
        if (parsed.supplements) {
          responseText = "Here are your supplements:\n" + parsed.supplements.map((s: any) => `${s.listNumber}. ${s.name} - ${s.amount}`).join("\n");
        } else if (parsed.days) {
          responseText = `${parsed.category} workouts (${parsed.total} days):\n` + parsed.days.map((d: any) => `Day ${d.dayNumber} [${d.status}] - ${d.exercises.length} exercises, intensity: ${d.intensity || 0}`).join("\n");
        } else if (parsed.success && parsed.message) {
          responseText = parsed.message;
        } else if (parsed.data) {
          responseText = "Here's the data:\n" + JSON.stringify(parsed.data, null, 2).substring(0, 1000);
        } else {
          responseText = parsed.message || "Action completed successfully!";
        }
      } catch {
        responseText = "Action completed successfully! The data has been updated.";
      }
    }

    return { text: responseText };
  } catch (err: any) {
    log(`Gemini web error: ${err.message}`, "gemini");
    return { text: "Sorry, I couldn't process that right now. Try again!" };
  }
}

export async function getGeminiComment(action: string, details: string): Promise<string> {
  try {
    const logsContext = await getAllLogsContext();

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `John just performed this action: ${action}\nDetails: ${details}\n\nGive a short, motivating comment (2-3 sentences max). Be specific about what he did.`,
      config: {
        systemInstruction: `You are John's personal AI workout assistant. Be supportive and motivating. Keep it brief.\n\nWorkout data:\n${logsContext}`,
      },
    });

    return response.text || "";
  } catch (err: any) {
    log(`Gemini comment error: ${err.message}`, "gemini");
    return "";
  }
}

export async function generateImageWithGemini(prompt: string, referenceImage?: { buffer: Buffer; mimeType: string }): Promise<{ text?: string; imageBuffer?: Buffer } | null> {
  try {
    const IMAGE_MODEL = "gemini-2.0-flash-exp";

    const parts: any[] = [];
    parts.push({ text: prompt });

    if (referenceImage) {
      const base64 = referenceImage.buffer.toString("base64");
      parts.push({ inlineData: { mimeType: referenceImage.mimeType, data: base64 } });
    }

    const response = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: [{ role: "user", parts }],
      config: {
        responseModalities: ["TEXT", "IMAGE"],
      } as any,
    });

    const result: { text?: string; imageBuffer?: Buffer } = {};
    const candidate = response.candidates?.[0];
    if (!candidate?.content?.parts) return null;

    for (const part of candidate.content.parts) {
      if ((part as any).text) {
        result.text = (part as any).text;
      } else if ((part as any).inlineData) {
        const imageData = (part as any).inlineData.data;
        result.imageBuffer = Buffer.from(imageData, "base64");
      }
    }

    return result;
  } catch (err: any) {
    log(`Gemini image generation error: ${err.message}`, "gemini");
    return null;
  }
}

export async function analyzeImageWithGemini(imageBuffer: Buffer, mimeType: string, prompt: string): Promise<string> {
  try {
    const base64 = imageBuffer.toString("base64");

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{
        role: "user",
        parts: [
          { text: prompt || "What do you see in this image? If it's fitness-related, provide relevant analysis." },
          { inlineData: { mimeType, data: base64 } },
        ],
      }],
      config: {
        systemInstruction: "You are John's personal AI workout assistant. Analyze images and provide helpful, fitness-focused commentary when relevant.",
      },
    });

    return response.text || "I couldn't analyze the image.";
  } catch (err: any) {
    log(`Gemini image error: ${err.message}`, "gemini");
    return "Sorry, I couldn't analyze that image right now.";
  }
}
