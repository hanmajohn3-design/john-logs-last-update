# John's Lock-In Logs

## Overview
Personal gym workout logging app (GYM-ONLY). Features a Telegram bot with Gemini AI for managing logs via natural language, a web dashboard with floating AI chat, workout planning calendar, profile panel (PRs + progress photos + quote), visitor tracking, backup/restore, and reminder system. All data stored in Railway MongoDB.

## Architecture
- **Frontend**: React + Vite + Tailwind CSS + Framer Motion (static build for Netlify CDN)
- **Backend**: Express.js (Replit) / Netlify Functions (Netlify) + MongoDB (Railway)
- **Bot**: node-telegram-bot-api (Replit: polling) / Telegram Webhook (Netlify: serverless)
- **AI**: Google Gemini API (gemini-2.5-flash) with function calling + Google Search grounding
- **Image Gen**: gemini-2.0-flash-exp with responseModalities for image generation
- **Database**: Railway MongoDB (connection in `server/railway_db.ts`)

## Key Features
- **Gym-only dashboard** - Workout day tracking, calorie burn graph, day cards
- **Calorie burn graph** - Visual daily calorie burn (Gemini AI estimated), scrollable with tooltips showing "cal" values
- **Workout Calendar** - Month view calendar showing planned workouts per day (Philippines TZ), color-coded by workout type, clickable popups with exercises list, AI-manageable
- **Profile Panel** - Personal bests (PRs), progress photos (before/now), motivational quote, workout calendar
- **Daily intake section** - Dynamic supplement list from MongoDB, manageable via TG Gemini AI
- **Disclaimer popup** - On-open glassmorphic disclaimer about supplement intake, sessionStorage-based (shows once per session)
- **Fullscreen chat** - Chat widget can toggle fullscreen via maximize button or Ctrl+K shortcut
- **Telegram bot** - Commands for CRUD + status + AI chat + browser memory + backup + reminders + calendar
- **Gemini AI (Telegram)** - Function calling with 27+ declared functions for natural language workout management, supplements, personal bests, quote, calendar events, persistent chat memory, image analysis, web search
- **Gemini AI (Web)** - Conversational AI with session history + persistent browser memory + Google Search grounding + calendar management
- **Web chat widget** - Enhanced floating chat with glassmorphic UI, quick prompts, message counter, scroll indicator, animated transitions, "/" slash command menu
- **Chat popup** - "Try my web chat AI!" cursive handwritten popup with arrow, auto-dismiss on click or 5min
- **Visitor tracking** - Fingerprint-based unique visitor detection, geo-location, referrer detection
- **TG notifications** - New visitor alerts + web chat message forwarding to owner
- **Web chat owner mode** - Full CRUD via web chat with Gemini AI function calling, password-protected destructive ops
- **Backup/Restore** - Export all data as JSON, upload .json to restore

## Database (MongoDB - Railway)
Collections: `days`, `visitors`, `chat_memory`, `browser_memory`, `reminders`, `backup_logs`, `counters`, `supplements`, `personal_bests`, `profile_images`, `quote`, `calendar_events`
- `days`: id, dayNumber, status, exercises (string array), category (gym only), calorieBurn (number, nullable)
- `visitors`: id, fingerprint, referrer, country, city, isUnique, visitedAt
- `chat_memory`: id, role, content, createdAt (TG bot conversation history)
- `browser_memory`: content, updatedAt (persistent web chat context, single-doc upsert)
- `reminders`: id, message, triggerAt, sent, createdAt
- `supplements`: id, name, amount, color (daily intake supplements, managed via TG AI)
- `personal_bests`: key, label, value, updatedAt (leg_press, free_bar_squat, smith_squat, bench_press, deadlift, arm_curl)
- `profile_images`: type (before/now), data (base64), mimeType, updatedAt
- `quote`: content (single motivational quote)
- `calendar_events`: date (YYYY-MM-DD), target, exercises (string array), notes (planned workout events)
- `backup_logs`: action, timestamp, details
- `counters`: auto-increment sequence tracking per collection

## File Structure
- `shared/schema.ts` - Drizzle schema (kept for Zod validation schemas)
- `shared/routes.ts` - API contract with Zod
- `server/railway_db.ts` - MongoDB connection (Railway)
- `server/mongo-storage.ts` - MongoStorage class (all CRUD + reminders + backup + export/import + calendar)
- `server/storage.ts` - IStorage interface + exports mongoStorage
- `server/migrate-to-mongo.ts` - One-time PostgreSQL → MongoDB migration
- `server/routes.ts` - Express routes + chat/visitor/calendar API
- `server/telegram.ts` - Telegram bot with all commands + AI + backup/restore + image support + reminders
- `server/gemini.ts` - Gemini AI service (TG: function calling + memory + image, Web: browser memory + search)
- `server/backend_py.ts` - Python bot API endpoints (/api/py/*), PYTHON_BOT_HOST configurable via env var
- `client/src/pages/Home.tsx` - Main page with AnimatedNumber, streak, greeting, gym stats
- `client/src/components/IntensityGraph.tsx` - Calorie burn bar graph (rebrand from intensity)
- `client/src/components/DailyIntake.tsx` - Supplements list
- `client/src/components/DayCard.tsx` - Day card (read-only)
- `client/src/components/ChatWidget.tsx` - Floating AI chat with fullscreen toggle + Ctrl+K shortcut
- `client/src/components/DisclaimerPopup.tsx` - Supplement disclaimer modal (sessionStorage)
- `client/src/components/ProfilePanel.tsx` - PRs, photos, quote, workout calendar
- `client/src/components/WorkoutCalendar.tsx` - Month calendar with Philippines TZ, color-coded events, popup details
- `client/src/hooks/use-visitor.ts` - Visitor fingerprint tracking
- `client/src/hooks/use-days.ts` - Day data fetching (10s auto-refresh)
- `netlify/functions/api.ts` - All API routes as Netlify serverless function (includes calendar)
- `netlify/functions/telegram-webhook.ts` - Telegram webhook handler
- `netlify/functions/check-reminders.ts` - Reminder checker (cron/external scheduler)
- `script/build.ts` - Production build (bundles mongodb + node-telegram-bot-api)
- `script/build-netlify.ts` - Frontend-only build for Netlify
- `script/purge-filler-days.ts` - One-time utility to remove placeholder days

## Environment Variables
- `MONGODB_URI` - MongoDB connection string (Railway)
- `TELEGRAM_BOT_TOKEN` - Telegram bot token
- `TELEGRAM_OWNER_ID` - Owner's Telegram user ID
- `GEMINI_API_KEY` - Google Gemini API key
- `SESSION_SECRET` - Express session secret (also Python bot API secret)
- `PYTHON_BOT_HOST` - Python bot host URL (optional, default placeholder)
- `PORT` - Server port (default 5000)

## Telegram Bot Commands (Gym-only)
/start, /help, /commands, /save_gym_d[N], /update_d[N]_gym, /gym_status_updated[N], /view_gym_d[N], /export_gym_logs, /delete_gym_d[N], /stats, /pbs, /calorie_burn, /ai [message], /clear_memory, /save_browser_memory, /dl_backup, /reminders
+ Photo upload (AI analysis), JSON file upload (backup restore)

## Gemini Function Calling (Telegram)
27+ functions: save_workout, update_workout, delete_workout, view_workout, view_all_workouts, mark_status_done, get_stats, get_intensity, export_logs, save_browser_memory, view_browser_memory, delete_browser_memory, clear_ai_memory, set_reminder, list_reminders, delete_reminder, update_reminder, view_supplements, add_supplement, update_supplement, delete_supplement, create_backup, get_last_backup_info, set_personal_best, view_personal_bests, set_quote, view_quote, set_calendar_event, get_calendar_event, delete_calendar_event, list_calendar_events

## API Endpoints
- GET /api/days?category=gym - List gym workout days
- POST /api/days - Create day (protected)
- PUT /api/days/:id - Update day (protected)
- DELETE /api/days/:id - Delete day (protected)
- GET /api/calendar - List all calendar events
- GET /api/calendar/:date - Get event for a specific date (YYYY-MM-DD)
- POST /api/calendar/:date - Create/update calendar event
- DELETE /api/calendar/:date - Delete calendar event
- GET /api/personal-bests - Get all PRs
- POST /api/personal-bests - Set a PR
- GET /api/quote - Get motivational quote
- POST /api/quote - Update quote
- GET /api/supplements - List supplements
- POST /api/supplements - Add supplement
- PUT /api/supplements/:id - Update supplement
- DELETE /api/supplements/:id - Delete supplement
- GET /api/profile-images - Get progress photos
- POST /api/profile-images - Upload/update photo
- GET /api/backup/download - Export all data as JSON
- POST /api/backup/upload - Restore from JSON (password protected)
- POST /api/visitor - Track visitor
- POST /api/chat - Web AI chat
- GET /api/py/* - Python bot read endpoints
- POST /api/py/save-day, /api/py/set-personal-best, /api/py/set-quote, /api/py/backup - Python bot write (secret required)
- GET /health - Healthcheck

## Netlify Deployment
The app is fully Netlify-compatible with serverless functions.

### Files
- `netlify.toml` - Build config, redirects, function settings
- `netlify/functions/api.ts` - All API routes (including calendar, supplements, profile, backup, chat, visitor)
- `netlify/functions/telegram-webhook.ts` - Telegram webhook handler (replaces polling)
- `netlify/functions/check-reminders.ts` - Reminder checker (call via cron/external scheduler)
- `script/build-netlify.ts` - Frontend build script for Netlify
- `script/setup-telegram-webhook.ts` - Register webhook with Telegram after deploy

### Netlify Environment Variables
- `TELEGRAM_BOT_TOKEN`, `SESSION_SECRET`, `GEMINI_API_KEY`, `MONGODB_URI`, `TELEGRAM_OWNER_ID`

### Setup Steps
1. Connect GitHub repo to Netlify
2. Set environment variables in Netlify dashboard
3. Deploy (build command: `npx tsx script/build-netlify.ts`)
4. After deploy, run: `npx tsx script/setup-telegram-webhook.ts https://your-site.netlify.app`
5. Set up a cron job to call `/cron/check-reminders` every minute for reminders

### Key Differences from Replit
- No long-running process — all serverless
- Telegram uses webhook instead of polling
- Reminders checked via external cron, not setInterval
- Frontend served by Netlify CDN
- API routes redirected: `/api/*` → `/.netlify/functions/api/*`

## Design
- Dark glassmorphic: --bg:#0b0f17, --accent:#7c5cff, --accent2:#38bdf8
- Glass panels with backdrop-blur, purple/cyan gradient accents
- Philippines timezone (Asia/Manila) for all date/time display
- Password for destructive ops: "john123"
