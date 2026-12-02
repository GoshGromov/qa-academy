#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Тренажёр по HTTP: методы, коды ответов, семантика. API /api/httptrainer/*."""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path

BASE = Path(__file__).resolve().parent
TASKS_PATH = BASE / "data" / "httptrainer-tasks.json"
STATE_PATH = BASE / "data" / "httptrainer-progress.json"
LOCK = threading.Lock()


def load_tasks() -> dict:
    return json.loads(TASKS_PATH.read_text(encoding="utf-8"))


def read_progress() -> dict:
    try:
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {"solved": [], "attempts": {}}


def write_progress(data: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, STATE_PATH)


def route(method: str, path: str, qs: dict, body: dict):
    if not path.startswith("/api/httptrainer"):
        return None
    data = load_tasks()
    prog = read_progress()

    if path in ("/api/httptrainer/tasks", "/api/httptrainer"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        return 200, {"tasks": [{"id": t["id"], "level": t["level"], "topic": t["topic"],
                                "question": t["question"], "multi": bool(t.get("multi"))}
                               for t in data["tasks"]]}

    if path.startswith("/api/httptrainer/task/"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        tid = path.rsplit("/", 1)[-1]
        t = next((x for x in data["tasks"] if x["id"] == tid), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        return 200, {"id": t["id"], "level": t["level"], "topic": t["topic"],
                     "question": t["question"], "options": t["options"],
                     "multi": bool(t.get("multi")),
                     "attempts": int(prog.get("attempts", {}).get(tid, 0)),
                     "solved": tid in prog.get("solved", [])}

    if path == "/api/httptrainer/check":
        if method != "POST":
            return 405, {"error": "Только POST"}
        body = body or {}
        t = next((x for x in data["tasks"] if x["id"] == body.get("id")), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        selected = set(body.get("selected") or [])
        if not selected:
            return 400, {"error": "Ничего не выбрано"}
        answer = set(t["answer"])
        ok = selected == answer
        with LOCK:
            prog = read_progress()
            key = t["id"]
            prog.setdefault("attempts", {})[key] = int(prog["attempts"].get(key, 0)) + 1
            if ok and key not in prog["solved"]:
                prog["solved"].append(key)
            write_progress(prog)
        return 200, {"ok": ok, "answer": sorted(answer), "explain": t["explain"],
                     "attempts": prog["attempts"][key],
                     "missing": sorted(answer - selected),
                     "extra": sorted(selected - answer)}

    if path == "/api/httptrainer/progress":
        if method == "GET":
            return 200, prog
        if method == "DELETE":
            with LOCK:
                write_progress({"solved": [], "attempts": {}})
            return 200, {"ok": True}
    return 404, {"error": "Эндпоинт не найден: " + path}
