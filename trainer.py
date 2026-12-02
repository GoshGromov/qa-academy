#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""SQL-тренажёр как модуль QA-Академии: API /api/trainer/*.

Логика проверки: пользовательский запрос выполняется на настоящей in-memory SQLite,
собранной из setup-скрипта задания, и сравнивается с эталоном как множество строк
(порядок важен только для заданий с "ordered": true).
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
from pathlib import Path

BASE = Path(__file__).resolve().parent
TASKS_PATH = BASE / "data" / "trainer-tasks.json"
STATE_PATH = BASE / "data" / "trainer-progress.json"
LOCK = threading.Lock()

FORBIDDEN = re.compile(
    r"\b(attach|detach|pragma|drop|create|insert|update|delete|alter|vacuum|reindex)\b", re.I)


def load_tasks() -> dict:
    return json.loads(TASKS_PATH.read_text(encoding="utf-8"))


def build_db(setup: str) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.executescript(setup)
    return conn


def read_only(conn: sqlite3.Connection) -> None:
    def auth(action, *_args):
        ok = (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION)
        return sqlite3.SQLITE_OK if action in ok else sqlite3.SQLITE_DENY
    conn.set_authorizer(auth)


def canon(rows):
    out = []
    for r in rows:
        out.append(tuple(round(v, 6) if isinstance(v, float) else v for v in r))
    return out


def check(task: dict, datasets: dict, user_sql: str) -> dict:
    sql = (user_sql or "").strip().rstrip(";").strip()
    if not sql:
        return {"ok": False, "error": "Пустой запрос"}
    if not re.match(r"^(select|with)\b", sql, re.I):
        return {"ok": False, "error": "Нужен запрос, начинающийся с SELECT (или WITH)"}
    if ";" in sql:
        return {"ok": False, "error": "Один запрос за раз: точка с запятой в середине не нужна"}
    if FORBIDDEN.search(sql):
        return {"ok": False, "error": "Тренажёр только читает данные: DDL/DML запрещены"}

    ds = datasets[task["dataset"]]
    ref = build_db(ds["setup"])
    expected_rows = canon(ref.execute(task["expected"]).fetchall())
    expected_cols = [d[0] for d in ref.execute(task["expected"]).description]

    conn = build_db(ds["setup"])
    read_only(conn)
    try:
        cur = conn.execute(sql)
        got_rows = canon(cur.fetchall())
        got_cols = [d[0] for d in cur.description] if cur.description else []
    except sqlite3.Error as e:
        return {"ok": False, "error": "Ошибка SQL: %s" % e}

    if len(got_cols) != len(expected_cols):
        return {"ok": False,
                "error": "Колонок %d, а нужно %d" % (len(got_cols), len(expected_cols)),
                "got_columns": got_cols, "expected_columns": expected_cols,
                "got": got_rows[:20], "expected": expected_rows[:20]}

    if task.get("ordered"):
        same = got_rows == expected_rows
    else:
        same = sorted(map(repr, got_rows)) == sorted(map(repr, expected_rows))

    if same:
        return {"ok": True, "rows": len(got_rows), "got": got_rows[:20],
                "columns": got_cols, "explanation": task["explanation"]}

    reordered = sorted(map(repr, got_rows)) == sorted(map(repr, expected_rows))
    note = "Порядок строк важен — проверь ORDER BY" if (task.get("ordered") and reordered) else "Результат не совпадает"
    return {"ok": False, "error": note,
            "got": got_rows[:20], "expected": expected_rows[:20],
            "extra": [r for r in got_rows if r not in expected_rows][:10],
            "missing": [r for r in expected_rows if r not in got_rows][:10],
            "columns": got_cols}


# ------------------------------------------------------------------ прогресс

def read_progress() -> dict:
    try:
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {"solved": [], "attempts": {}, "hints_used": {}}


def write_progress(data: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, STATE_PATH)


def merge_progress(cur: dict, new: dict) -> dict:
    solved = sorted(set(cur.get("solved", [])) | set(new.get("solved", [])))
    attempts = dict(cur.get("attempts", {}))
    for k, v in (new.get("attempts") or {}).items():
        attempts[k] = max(int(attempts.get(k, 0)), int(v))
    hints = dict(cur.get("hints_used", {}))
    for k, v in (new.get("hints_used") or {}).items():
        hints[k] = max(int(hints.get(k, 0)), int(v))
    return {"solved": solved, "attempts": attempts, "hints_used": hints}


# ------------------------------------------------------------------ маршруты

def route(method: str, path: str, qs: dict, body: dict):
    """Возвращает (status, payload) или None, если путь не наш."""
    if not path.startswith("/api/trainer"):
        return None
    data = load_tasks()

    if path in ("/api/trainer/tasks", "/api/trainer"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        return 200, {
            "tasks": [{"id": t["id"], "title": t["title"], "level": t["level"],
                       "task": t["task"], "dataset": t["dataset"]} for t in data["tasks"]],
            "datasets": {k: {"title": v["title"], "schema": v["schema"]}
                         for k, v in data["datasets"].items()}}

    if path.startswith("/api/trainer/task/"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        tid = path.rsplit("/", 1)[-1]
        t = next((x for x in data["tasks"] if x["id"] == tid), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        ds = data["datasets"][t["dataset"]]
        conn = build_db(ds["setup"])
        tables = {}
        for name in re.findall(r"CREATE TABLE (\w+)", ds["setup"]):
            cur = conn.execute("SELECT * FROM %s LIMIT 5" % name)
            tables[name] = {"columns": [d[0] for d in cur.description],
                            "rows": [list(r) for r in cur.fetchall()]}
        return 200, {**t, "tables": tables, "schema": ds["schema"],
                     "dataset_title": ds["title"]}

    if path == "/api/trainer/check":
        if method != "POST":
            return 405, {"error": "Только POST"}
        t = next((x for x in data["tasks"] if x["id"] == (body or {}).get("id")), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        with LOCK:
            res = check(t, data["datasets"], (body or {}).get("sql", ""))
            prog = read_progress()
            key = t["id"]
            prog["attempts"][key] = int(prog["attempts"].get(key, 0)) + 1
            if res.get("ok") and key not in prog["solved"]:
                prog["solved"].append(key)
            write_progress(prog)
        res["attempts"] = prog["attempts"][key]
        return 200, res

    if path == "/api/trainer/progress":
        if method == "GET":
            return 200, read_progress()
        if method in ("POST", "PUT"):
            with LOCK:
                merged = merge_progress(read_progress(), body or {})
                write_progress(merged)
            return 200, merged
        if method == "DELETE":
            with LOCK:
                empty = {"solved": [], "attempts": {}, "hints_used": {}}
                write_progress(empty)
            return 200, {"ok": True}
    return 404, {"error": "Эндпоинт не найден: " + path}
