"""
TG.py — John's Lock-In Logs | Telegram Bot (Python)
====================================================
Host this on PythonAnywhere (or any Python host).
Set these environment variables before running:
  BOT_TOKEN       = your Telegram bot token
  OWNER_ID        = your Telegram user ID (int)
  BACKEND_URL     = https://your-replit-or-netlify-app.repl.co
  BOT_SECRET      = must match SESSION_SECRET on the backend (default: lockin-bot-secret)

Install deps:
  pip install pytelegrambotapi requests

Run:
  python TG.py
"""

import os
import json
import requests
import telebot
from telebot import types
from datetime import datetime

BOT_TOKEN   = os.environ.get("BOT_TOKEN", "YOUR_BOT_TOKEN_HERE")
OWNER_ID    = int(os.environ.get("OWNER_ID", "0"))
BACKEND_URL = os.environ.get("BACKEND_URL", "https://your-app.replit.app")
BOT_SECRET  = os.environ.get("BOT_SECRET", "lockin-bot-secret")

bot = telebot.TeleBot(BOT_TOKEN, parse_mode="HTML")


def is_owner(message) -> bool:
    return message.from_user.id == OWNER_ID


def api(path: str, method: str = "GET", body: dict = None):
    """Call the backend API."""
    url = f"{BACKEND_URL}{path}"
    headers = {"Content-Type": "application/json"}
    try:
        if method == "GET":
            r = requests.get(url, headers=headers, timeout=15)
        else:
            r = requests.post(url, json=body or {}, headers=headers, timeout=15)
        r.raise_for_status()
        return r.json()
    except Exception as e:
        return {"ok": False, "message": str(e)}


def api_py(path: str, method: str = "GET", body: dict = None):
    """Call the /api/py/* bridge endpoints (require secret)."""
    if body is None:
        body = {}
    body["secret"] = BOT_SECRET
    return api(f"/api/py{path}", method=method, body=body)


# ─── /start ───────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["start", "help"])
def cmd_start(msg):
    if not is_owner(msg):
        return
    text = (
        "<b>John's Lock-In Logs Bot</b>\n\n"
        "<b>Workout Commands:</b>\n"
        "/days — list all gym days\n"
        "/day &lt;n&gt; — details for day N\n"
        "/save &lt;n&gt; &lt;exercises...&gt; — save/update a day\n"
        "/delete &lt;n&gt; — delete a day\n\n"
        "<b>Personal Bests:</b>\n"
        "/pbs — show all personal bests\n"
        "/pb &lt;key&gt; &lt;value&gt; — set a PB\n"
        "  Keys: leg_press, free_bar_squat, smith_squat,\n"
        "        bench_press, deadlift, arm_curl\n\n"
        "<b>Supplements:</b>\n"
        "/supps — list supplements\n\n"
        "<b>Quote:</b>\n"
        "/quote — show current quote\n"
        "/setquote &lt;text&gt; — change quote\n\n"
        "<b>Backup:</b>\n"
        "/backup — download full JSON backup\n\n"
        "<b>Info:</b>\n"
        "/health — check backend connection"
    )
    bot.reply_to(msg, text)


# ─── /health ──────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["health"])
def cmd_health(msg):
    if not is_owner(msg):
        return
    data = api_py("/health")
    if data.get("ok"):
        bot.reply_to(msg, f"✅ Backend online\n{data.get('pythonBotHost', '')}")
    else:
        bot.reply_to(msg, f"❌ Backend error: {data.get('message', 'unknown')}")


# ─── /days ────────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["days"])
def cmd_days(msg):
    if not is_owner(msg):
        return
    data = api_py("/days")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message', 'Error')}")
        return
    days = data.get("days", [])
    if not days:
        bot.reply_to(msg, "No gym days logged yet.")
        return
    lines = [f"<b>Gym Days ({len(days)} total)</b>\n"]
    for d in days:
        status_icon = "✅" if d["status"] == "Logged" else "📋"
        cal = f" • {d['calorieBurn']} cal" if d.get("calorieBurn") else ""
        lines.append(f"{status_icon} <b>Day {d['dayNumber']}</b>{cal} ({len(d['exercises'])} exercises)")
    bot.reply_to(msg, "\n".join(lines))


# ─── /day <n> ─────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["day"])
def cmd_day(msg):
    if not is_owner(msg):
        return
    parts = msg.text.strip().split(maxsplit=1)
    if len(parts) < 2 or not parts[1].isdigit():
        bot.reply_to(msg, "Usage: /day &lt;number&gt;")
        return
    day_n = int(parts[1])
    data = api_py("/days")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message')}")
        return
    days = data.get("days", [])
    day = next((d for d in days if d["dayNumber"] == day_n), None)
    if not day:
        bot.reply_to(msg, f"Day {day_n} not found.")
        return
    cal_line = f"\n🔥 <b>Calories:</b> {day['calorieBurn']} cal" if day.get("calorieBurn") else ""
    exercises = "\n".join(f"  • {e}" for e in day["exercises"]) or "  (none)"
    text = (
        f"<b>Day {day['dayNumber']}</b> — {day['status']}{cal_line}\n\n"
        f"<b>Exercises:</b>\n{exercises}"
    )
    bot.reply_to(msg, text)


# ─── /save <n> <exercise1; exercise2; ...> ────────────────────────────────────

@bot.message_handler(commands=["save"])
def cmd_save(msg):
    if not is_owner(msg):
        return
    parts = msg.text.strip().split(maxsplit=2)
    if len(parts) < 3 or not parts[1].isdigit():
        bot.reply_to(msg, "Usage: /save &lt;day_number&gt; &lt;exercise1; exercise2; ...&gt;")
        return
    day_n = int(parts[1])
    raw = parts[2]
    exercises = [e.strip() for e in raw.split(";") if e.strip()]
    if not exercises:
        bot.reply_to(msg, "No exercises provided. Separate them with semicolons.")
        return
    data = api_py("/save-day", method="POST", body={"dayNumber": day_n, "exercises": exercises, "status": "Logged"})
    if data.get("ok"):
        bot.reply_to(msg, f"✅ {data.get('message', 'Saved')} — Day {day_n} with {len(exercises)} exercises.")
    else:
        bot.reply_to(msg, f"❌ {data.get('message', 'Error saving day')}")


# ─── /delete <n> ─────────────────────────────────────────────────────────────

@bot.message_handler(commands=["delete"])
def cmd_delete(msg):
    if not is_owner(msg):
        return
    parts = msg.text.strip().split()
    if len(parts) < 2 or not parts[1].isdigit():
        bot.reply_to(msg, "Usage: /delete &lt;day_number&gt;")
        return
    day_n = int(parts[1])
    data = api(f"/api/days/{day_n}/gym", method="DELETE")
    if data.get("ok") or data.get("message", "").lower().startswith("deleted"):
        bot.reply_to(msg, f"🗑 Day {day_n} deleted.")
    else:
        # Try via the standard delete endpoint
        bot.reply_to(msg, f"Note: {data.get('message', 'Delete attempted. Check the dashboard.')}")


# ─── /pbs ─────────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["pbs"])
def cmd_pbs(msg):
    if not is_owner(msg):
        return
    data = api_py("/personal-bests")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message')}")
        return
    bests = data.get("personalBests", [])
    LABELS = {
        "leg_press": "Leg Press",
        "free_bar_squat": "Free Bar Squats",
        "smith_squat": "Smith Machine Squats",
        "bench_press": "Bench Press",
        "deadlift": "Dead Lift",
        "arm_curl": "1 Arm Curl",
    }
    lines = ["<b>Personal Bests (PRs)</b>\n"]
    for b in bests:
        label = LABELS.get(b["key"], b["key"])
        value = b.get("value") or "<i>not set</i>"
        lines.append(f"🏆 <b>{label}:</b> {value}")
    bot.reply_to(msg, "\n".join(lines))


# ─── /pb <key> <value> ───────────────────────────────────────────────────────

@bot.message_handler(commands=["pb"])
def cmd_pb(msg):
    if not is_owner(msg):
        return
    parts = msg.text.strip().split(maxsplit=2)
    valid_keys = ["leg_press", "free_bar_squat", "smith_squat", "bench_press", "deadlift", "arm_curl"]
    if len(parts) < 3 or parts[1] not in valid_keys:
        bot.reply_to(
            msg,
            "Usage: /pb &lt;key&gt; &lt;value&gt;\n\n"
            "Valid keys:\n" + "\n".join(f"  • {k}" for k in valid_keys)
        )
        return
    key, value = parts[1], parts[2]
    data = api_py("/set-personal-best", method="POST", body={"key": key, "value": value})
    if data.get("ok"):
        bot.reply_to(msg, f"✅ Updated: <b>{key}</b> = {value}")
    else:
        bot.reply_to(msg, f"❌ {data.get('message')}")


# ─── /supps ───────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["supps"])
def cmd_supps(msg):
    if not is_owner(msg):
        return
    data = api_py("/supplements")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message')}")
        return
    supps = data.get("supplements", [])
    if not supps:
        bot.reply_to(msg, "No supplements found.")
        return
    lines = ["<b>Daily Supplement Stack</b>\n"]
    for s in supps:
        lines.append(f"💊 <b>{s['name']}</b>: {s['amount']}")
    bot.reply_to(msg, "\n".join(lines))


# ─── /quote ───────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["quote"])
def cmd_quote(msg):
    if not is_owner(msg):
        return
    data = api_py("/quote")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message')}")
        return
    content = data.get("content", "No quote set.")
    bot.reply_to(msg, f"💬 <i>{content}</i>")


# ─── /setquote <text> ─────────────────────────────────────────────────────────

@bot.message_handler(commands=["setquote"])
def cmd_setquote(msg):
    if not is_owner(msg):
        return
    parts = msg.text.strip().split(maxsplit=1)
    if len(parts) < 2:
        bot.reply_to(msg, "Usage: /setquote &lt;your motivational quote&gt;")
        return
    content = parts[1]
    data = api_py("/set-quote", method="POST", body={"content": content})
    if data.get("ok"):
        bot.reply_to(msg, f"✅ Quote updated:\n💬 <i>{content}</i>")
    else:
        bot.reply_to(msg, f"❌ {data.get('message')}")


# ─── /backup ──────────────────────────────────────────────────────────────────

@bot.message_handler(commands=["backup"])
def cmd_backup(msg):
    if not is_owner(msg):
        return
    bot.reply_to(msg, "⏳ Generating backup...")
    data = api_py("/backup", method="POST")
    if not data.get("ok"):
        bot.reply_to(msg, f"❌ {data.get('message')}")
        return
    backup_data = data.get("data", {})
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"lockin_backup_{timestamp}.json"
    json_bytes = json.dumps(backup_data, indent=2, ensure_ascii=False).encode("utf-8")
    bot.send_document(
        msg.chat.id,
        (filename, json_bytes, "application/json"),
        caption=f"✅ Backup — {timestamp}\n{len(backup_data.get('days', []))} days logged"
    )


# ─── Catch-all for non-owners ─────────────────────────────────────────────────

@bot.message_handler(func=lambda m: True)
def handle_other(msg):
    if not is_owner(msg):
        return


# ─── Main ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print(f"Lock-In Bot starting... Owner ID: {OWNER_ID}")
    print(f"Backend: {BACKEND_URL}")
    bot.infinity_polling(timeout=30, long_polling_timeout=20)
