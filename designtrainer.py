#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Тренажёр тест-дизайна: граничные значения и классы эквивалентности.

API /api/designtrainer/*. Проверка — сравнение введённого набора значений
с эталонным набором границ (допуск 1e-9 для дробных).
"""
from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path

BASE = Path(__file__).resolve().parent
TASKS_PATH = BASE / "data" / "designtrainer-tasks.json"
STATE_PATH = BASE / "data" / "designtrainer-progress.json"
LOCK = threading.Lock()
PASS = 80


def load_tasks() -> dict:
    return json.loads(TASKS_PATH.read_text(encoding="utf-8"))


def read_progress() -> dict:
    try:
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {"solved": [], "best": {}, "attempts": {}}


def write_progress(data: dict) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, STATE_PATH)


def _norm_date(s: str) -> str:
    m = re.match(r"^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$", s.strip())
    if not m:
        return s.strip()
    d, mo, y = m.groups()
    return f"{int(d):02d}.{int(mo):02d}.{y}"


def parse_values(raw: str, kind: str) -> tuple[list, list]:
    """Возвращает (разобранные значения, непонятные куски)."""
    parts = [p for p in re.split(r"[,;\n\r\t ]+", (raw or "").strip()) if p]
    good, bad = [], []
    for p in parts:
        try:
            if kind == "date":
                n = _norm_date(p)
                if re.match(r"^\d{2}\.\d{2}\.\d{4}$", n):
                    good.append(n)
                else:
                    bad.append(p)
            else:
                good.append(round(float(p.replace(",", ".")), 6))
        except ValueError:
            bad.append(p)
    # уникальные с сохранением порядка
    seen, uniq = set(), []
    for v in good:
        if v not in seen:
            seen.add(v)
            uniq.append(v)
    return uniq, bad


def _fmt(v, task) -> str:
    if isinstance(v, str):
        return v
    if task["kind"] == "length":
        return f"{v:g} символ(ов)"
    if task["kind"] == "decimal":
        return f"{v:.2f}".rstrip("0").rstrip(".") or "0"
    return f"{v:g}"


def score_task(task: dict, raw: str) -> dict:
    values, bad = parse_values(raw, task["kind"])
    expected = task["expected"]

    def eq(a, b):
        if isinstance(a, str) or isinstance(b, str):
            return a == b
        return abs(float(a) - float(b)) < 1e-9

    hits = [e for e in expected if any(eq(e, v) for v in values)]
    missing = [e for e in expected if not any(eq(e, v) for v in values)]
    # лишние: то, что не совпало ни с одной ожидаемой границей
    redundant = [v for v in values if not any(eq(e, v) for e in expected)]

    score = round(100 * len(hits) / len(expected)) if expected else 0
    return {
        "score": score, "max": 100, "passed": score >= PASS,
        "hits": [_fmt(v, task) for v in hits],
        "missing": [_fmt(v, task) for v in missing],
        "redundant": [_fmt(v, task) for v in redundant],
        "unparsed": bad,
        "explanation": task["explanation"],
        "expected_pretty": [_fmt(v, task) for v in expected],
    }


def route(method: str, path: str, qs: dict, body: dict):
    if not path.startswith("/api/designtrainer"):
        return None
    data = load_tasks()
    prog = read_progress()

    if path in ("/api/designtrainer/tasks", "/api/designtrainer"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        return 200, {"tasks": [{"id": t["id"], "level": t["level"], "title": t["title"],
                                "rule": t["rule"], "kind": t["kind"], "unit": t["unit"]}
                               for t in data["tasks"]]}

    if path.startswith("/api/designtrainer/task/"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        tid = path.rsplit("/", 1)[-1]
        t = next((x for x in data["tasks"] if x["id"] == tid), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        return 200, {"id": t["id"], "level": t["level"], "title": t["title"], "rule": t["rule"],
                     "kind": t["kind"], "unit": t["unit"], "hint": t["hint"],
                     "attempts": int(prog.get("attempts", {}).get(tid, 0)),
                     "solved": tid in prog.get("solved", [])}

    if path == "/api/designtrainer/check":
        if method != "POST":
            return 405, {"error": "Только POST"}
        body = body or {}
        t = next((x for x in data["tasks"] if x["id"] == body.get("id")), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        raw = (body.get("values") or "").strip()
        if not raw:
            return 400, {"error": "Введите значения"}
        res = score_task(t, raw)
        with LOCK:
            prog = read_progress()
            key = t["id"]
            prog.setdefault("attempts", {})[key] = int(prog["attempts"].get(key, 0)) + 1
            if res["score"] > int(prog.setdefault("best", {}).get(key, 0)):
                prog["best"][key] = res["score"]
            if res["passed"] and key not in prog["solved"]:
                prog["solved"].append(key)
            write_progress(prog)
        res["attempts"] = prog["attempts"][key]
        res["hint"] = t["hint"]
        return 200, res

    if path == "/api/designtrainer/progress":
        if method == "GET":
            return 200, prog
        if method == "DELETE":
            with LOCK:
                write_progress({"solved": [], "best": {}, "attempts": {}})
            return 200, {"ok": True}
    return 404, {"error": "Эндпоинт не найден: " + path}
