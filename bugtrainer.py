#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Тренажёр по баг-репортам: API /api/bugtrainer/*.

Проверка не «угадай слово», а рубрика: заголовок (что+где), шаги (воспроизводимость),
ожидаемый/фактический результат, окружение, severity и priority по классике QA.
"""
from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path

BASE = Path(__file__).resolve().parent
TASKS_PATH = BASE / "data" / "bugtrainer-tasks.json"
STATE_PATH = BASE / "data" / "bugtrainer-progress.json"
LOCK = threading.Lock()

WEIGHTS = {"title": 30, "steps": 25, "expected": 10, "actual": 10, "env": 5,
           "severity": 10, "priority": 10}
PASS = 75

SEVERITIES = ["Critical", "Major", "Minor", "Trivial"]
PRIORITIES = ["Blocker", "High", "Medium", "Low"]


def load_tasks() -> dict:
    return json.loads(TASKS_PATH.read_text(encoding="utf-8"))


def _norm(t: str) -> str:
    return re.sub(r"\s+", " ", (t or "").strip().lower())


def _hit(text: str, group: list) -> bool:
    t = _norm(text)
    return any(_norm(w) in t for w in group)


def _hit_any(text: str, groups) -> bool:
    """groups — либо список альтернатив, либо список групп (достаточно одной группы)."""
    if not groups:
        return True
    if isinstance(groups[0], list):
        return any(_hit(text, g) for g in groups)
    return _hit(text, groups)


def _lines(text: str) -> list[str]:
    return [x for x in (text or "").splitlines() if x.strip()]


def score_task(task: dict, f: dict) -> dict:
    exp = task["expected"]
    checks = []

    # 1. заголовок: все группы ключевых слов + запрещённые формулировки
    title = f.get("title", "")
    title_groups = [_hit(title, g) for g in exp.get("title_keywords", [])]
    title_ok = bool(title_groups) and all(title_groups)
    bad = [w for w in exp.get("title_forbidden", []) if _norm(w) in _norm(title)]
    if bad:
        title_ok = False
    checks.append({
        "key": "title", "name": "Заголовок", "ok": title_ok, "weight": WEIGHTS["title"],
        "tip": ("В заголовке нужны и объект, и условие появления бага." if not all(title_groups)
                else "Уберите общие слова — в заголовке нужна суть, а не «баг/сломалось»." if bad
                else "Заголовок информативный: видно, что и где сломано.")
    })

    # 2. шаги
    steps_text = f.get("steps", "")
    steps_groups = [_hit(steps_text, g) for g in exp.get("steps_keywords", [])]
    n_lines = len(_lines(steps_text))
    steps_ok = all(steps_groups) and n_lines >= exp.get("min_steps", 3)
    checks.append({
        "key": "steps", "name": "Шаги воспроизведения", "ok": steps_ok, "weight": WEIGHTS["steps"],
        "tip": ("Нужно больше шагов: опишите путь от запуска до момента бага." if n_lines < exp.get("min_steps", 3)
                else "В шагах не хватает деталей сценария — проверьте, что путь воспроизводим." if not all(steps_groups)
                else "Шаги воспроизводимые: по ним баг можно повторить.")
    })

    # 3-4. ожидаемый и фактический результат
    for key, name, groups_key in (("expected", "Ожидаемый результат", "expected_keywords"),
                                  ("actual", "Фактический результат", "actual_keywords")):
        val = f.get(key, "")
        ok = bool(_norm(val)) and _hit_any(val, exp.get(groups_key, []))
        checks.append({
            "key": key, "name": name, "ok": ok, "weight": WEIGHTS[key],
            "tip": ("Заполните поле: без него непонятно, что считается багом." if not _norm(val)
                    else "Сформулируйте конкретнее: что должно происходить / что происходит на самом деле.")
            if not ok else f"{name}: сформулирован корректно."
        })

    # 5. окружение
    env = f.get("env", "")
    env_ok = bool(_norm(env)) and _hit_any(env, exp.get("env_keywords", []))
    checks.append({
        "key": "env", "name": "Окружение", "ok": env_ok, "weight": WEIGHTS["env"],
        "tip": "Укажите платформу и версию — без них баг могут не воспроизвести."
        if not env_ok else "Окружение указано."
    })

    # 6-7. severity и priority
    sev_ok = (f.get("severity") or "") == exp.get("severity")
    prio_ok = (f.get("priority") or "") == exp.get("priority")
    checks.append({
        "key": "severity", "name": "Severity", "ok": sev_ok, "weight": WEIGHTS["severity"],
        "tip": f"Ожидается {exp.get('severity')}: severity — это сила вреда для пользователя."
        if not sev_ok else "Severity верная."
    })
    checks.append({
        "key": "priority", "name": "Priority", "ok": prio_ok, "weight": WEIGHTS["priority"],
        "tip": f"Ожидается {exp.get('priority')}: priority — срочность для бизнеса, не то же самое, что severity."
        if not prio_ok else "Priority верная."
    })

    total = sum(c["weight"] for c in checks if c["ok"])
    return {"score": total, "max": sum(WEIGHTS.values()), "passed": total >= PASS,
            "checks": checks, "reference": task["reference"] if total >= PASS else None}


# ------------------------------------------------------------------ прогресс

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


def merge_progress(cur: dict, new: dict) -> dict:
    solved = sorted(set(cur.get("solved", [])) | set(new.get("solved", [])))
    out = {"solved": solved, "best": dict(cur.get("best", {})), "attempts": dict(cur.get("attempts", {}))}
    for k, v in (new.get("best") or {}).items():
        out["best"][k] = max(int(out["best"].get(k, 0)), int(v))
    for k, v in (new.get("attempts") or {}).items():
        out["attempts"][k] = max(int(out["attempts"].get(k, 0)), int(v))
    return out


# ------------------------------------------------------------------ маршруты

def route(method: str, path: str, qs: dict, body: dict):
    if not path.startswith("/api/bugtrainer"):
        return None
    data = load_tasks()

    if path in ("/api/bugtrainer/tasks", "/api/bugtrainer"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        return 200, {"tasks": [{"id": t["id"], "level": t["level"], "title": t["title"],
                                "story": t["story"]} for t in data["tasks"]],
                     "severities": SEVERITIES, "priorities": PRIORITIES}

    if path.startswith("/api/bugtrainer/task/"):
        if method != "GET":
            return 405, {"error": "Только GET"}
        tid = path.rsplit("/", 1)[-1]
        t = next((x for x in data["tasks"] if x["id"] == tid), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        prog = read_progress()
        attempts = int(prog.get("attempts", {}).get(tid, 0))
        payload = {"id": t["id"], "level": t["level"], "title": t["title"], "story": t["story"],
                   "hints": t["hints"], "severities": SEVERITIES, "priorities": PRIORITIES,
                   "attempts": attempts}
        # эталонные формулировки — только после двух попыток
        if attempts >= 2 or qs.get("ref", ["0"])[0] == "1":
            payload["reference"] = t["reference"]
        return 200, payload

    if path == "/api/bugtrainer/check":
        if method != "POST":
            return 405, {"error": "Только POST"}
        body = body or {}
        t = next((x for x in data["tasks"] if x["id"] == body.get("id")), None)
        if not t:
            return 404, {"error": "нет такого задания"}
        if (body.get("fields", {}).get("severity") or "") not in SEVERITIES:
            return 400, {"error": "Некорректная severity"}
        if (body.get("fields", {}).get("priority") or "") not in PRIORITIES:
            return 400, {"error": "Некорректная priority"}
        res = score_task(t, body.get("fields", {}))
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
        res["hints"] = t["hints"]
        res["explanation"] = t["explanation"]
        return 200, res

    if path == "/api/bugtrainer/progress":
        if method == "GET":
            return 200, read_progress()
        if method in ("POST", "PUT"):
            with LOCK:
                merged = merge_progress(read_progress(), body or {})
                write_progress(merged)
            return 200, merged
        if method == "DELETE":
            with LOCK:
                write_progress({"solved": [], "best": {}, "attempts": {}})
            return 200, {"ok": True}
    return 404, {"error": "Эндпоинт не найден: " + path}
