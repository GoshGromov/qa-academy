#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QA-Академия — локальный сервер.
Только стандартная библиотека Python. Запуск: python3 server.py
Служит: статику (public/), API прогресса (/api/progress) и mock-API для тренажёра (/api/mock/...).
"""
import json
import os
import re
import sys
import threading
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote
import trainer
import bugtrainer
import httptrainer
import designtrainer

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
DATA_DIR = os.path.join(ROOT, "data")
PROGRESS_FILE = os.path.join(DATA_DIR, "progress.json")
HOST = "0.0.0.0"
PORT = int(os.environ.get("QA_PORT", "8787"))
NAME_RE = re.compile(r"^[\w А-Яа-яЁё\-]{1,40}$")
MAX_BODY = 1_000_000
MAX_PROGRESS = 512 * 1024

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
}

def now():
    return datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")

# ---------------------------------------------------------------------------
# Mock-БД для тренажёра API
# ---------------------------------------------------------------------------
def seed():
    def u(i, name, email, role, status, city, pw):
        return {"id": i, "name": name, "email": email, "role": role,
                "status": status, "city": city, "created_at": "2025-0%d-0%dT10:00:00Z" % (i % 9 + 1, i % 8 + 1),
                "password": pw}
    users = [
        u(1, "Анна Смирнова", "anna@example.com", "qa", "active", "Москва", "anna123"),
        u(2, "Иван Петров", "ivan@example.com", "dev", "active", "Санкт-Петербург", "ivan123"),
        u(3, "Мария Кузнецова", "maria@example.com", "pm", "active", "Казань", "maria123"),
        u(4, "Пётр Волков", "petr@example.com", "ops", "vacation", "Новосибирск", "petr123"),
        u(5, "Ольга Фёдорова", "olga@example.com", "qa_lead", "active", "Москва", "olga123"),
        u(6, "Дмитрий Соколов", "dmitry@example.com", "design", "blocked", "Екатеринбург", "dmitry123"),
        u(7, "Елена Морозова", "elena@example.com", "qa", "active", "Самара", "elena123"),
        u(8, "Никита Орлов", "nikita@example.com", "dev", "active", "Москва", "nikita123"),
    ]
    posts = [
        {"id": 1, "user_id": 1, "title": "Чек-лист: тестирование формы оплаты", "published": True, "views": 1240},
        {"id": 2, "user_id": 5, "title": "Как мы перешли на Playwright", "published": True, "views": 5312},
        {"id": 3, "user_id": 7, "title": "SQL для тестировщика: 10 запросов", "published": True, "views": 890},
        {"id": 4, "user_id": 3, "title": "Черновик: план релиза 2.6", "published": False, "views": 12},
        {"id": 5, "user_id": 2, "title": "Автотесты в CI: с чего начать", "published": True, "views": 3478},
    ]
    return {"users": users, "posts": posts, "seq": {"user": 9, "post": 100}}

DB = seed()
LOCK = threading.Lock()
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ROLES = {"qa", "qa_lead", "dev", "pm", "ops", "design", "other"}

def public_user(u):
    return {k: v for k, v in u.items() if k != "password"}

# ---------------------------------------------------------------------------
# Прогресс
# ---------------------------------------------------------------------------
def read_progress():
    try:
        with open(PROGRESS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            if not isinstance(data, dict):
                data = {}
            data.setdefault("profiles", {})
            return data
    except (OSError, ValueError):
        return {"profiles": {}}

def write_progress(data):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = PROGRESS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, PROGRESS_FILE)


OWNER_DEFAULT = "Владелец"


def owner_name(store):
    """Имя единственного профиля. Если его нет — миграция: берём самый наполненный."""
    if store.get("owner"):
        return store["owner"]
    best_name, best_len = None, -1
    for name, data in (store.get("profiles") or {}).items():
        if not isinstance(data, dict):
            continue
        n = len(data.get("modules") or {})
        if n > best_len:
            best_name, best_len = name, n
    store["owner"] = best_name or OWNER_DEFAULT
    return store["owner"]


def _int(v):
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0


def merge_progress(old, new):
    """Монотонное слияние: прогресс только растёт, даже если пишет старое устройство."""
    out = dict(old) if isinstance(old, dict) else {}
    out["v"] = (new or {}).get("v") or out.get("v", 1)
    out.setdefault("modules", {})
    for mid, np in ((new or {}).get("modules") or {}).items():
        if not isinstance(np, dict):
            continue
        op = out["modules"].get(mid) or {}
        merged = dict(op)
        if np.get("theory"):
            merged["theory"] = True
        if isinstance(np.get("quiz"), dict):
            oq = op.get("quiz") or {}
            nq = np["quiz"]
            merged["quiz"] = {
                "score": max(_int(oq.get("score")), _int(nq.get("score"))),
                "total": nq.get("total") or oq.get("total"),
                "passed": bool(oq.get("passed") or nq.get("passed")),
            }
        if isinstance(np.get("labs"), dict):
            labs = dict(op.get("labs") or {})
            for slug, nl in np["labs"].items():
                if not isinstance(nl, dict):
                    continue
                ol = labs.get(slug) or {}
                labs[slug] = {"passed": bool(ol.get("passed") or nl.get("passed")),
                              "score": max(_int(ol.get("score")), _int(nl.get("score")))}
            merged["labs"] = labs
        out["modules"][mid] = merged
    return out

# ---------------------------------------------------------------------------
# HTTP-обработчик
# ---------------------------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    server_version = "QAAcademy/1.0"

    def handle_one_request(self):
        """Клиент может оборвать соединение (закрытая вкладка, отмена preload) —
        это штатное явление, не засоряем лог трейсбеками."""
        try:
            super().handle_one_request()
        except (ConnectionResetError, BrokenPipeError):
            self.close_connection = True

    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stderr.write("[%s] %s %s\n" % (now(), self.address_string(), fmt % args))

    # --- утилиты ---
    def _send(self, code, obj=None, raw=None, ctype="application/json; charset=utf-8", extra=None):
        if raw is not None:
            body = raw
        elif obj is not None:
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        else:
            body = b""
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if body:
            self.wfile.write(body)

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            raise ValueError("Пустое или слишком большое тело запроса")
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise ValueError("Некорректный JSON")

    def _serve_static(self, path):
        clean = posix_path(path)
        if clean is None:
            return self._send(400, {"error": "Некорректный путь"})
        full = os.path.join(PUBLIC, clean)
        if os.path.isdir(full):
            full = os.path.join(full, "index.html")
        if not os.path.isfile(full):
            return self._send(404, {"error": "Файл не найден: " + clean})
        ext = os.path.splitext(full)[1].lower()
        ctype = MIME.get(ext, "application/octet-stream")
        with open(full, "rb") as f:
            return self._send(200, raw=f.read(), ctype=ctype)

    # --- маршруты mock-API ---
    def _api_mock_users(self, method, path, qs, body):
        m = re.match(r"^/api/mock/users(?:/(\d+))?$", path)
        if not m:
            return None
        with LOCK:
            users = DB["users"]
            uid = m.group(1)
            if method == "GET":
                if uid is not None:
                    u = next((x for x in users if x["id"] == int(uid)), None)
                    if u is None:
                        return self._send(404, {"error": "Пользователь с id=%s не найден" % uid})
                    return self._send(200, public_user(u))
                res = users
                for key in ("status", "role", "city"):
                    if key in qs:
                        res = [x for x in res if x[key] == qs[key][0]]
                return self._send(200, [public_user(x) for x in res])
            if method == "POST":
                body = body or {}
                errors = {}
                name = str(body.get("name", "")).strip()
                email = str(body.get("email", "")).strip()
                if not name:
                    errors["name"] = "Поле name обязательно"
                if not email:
                    errors["email"] = "Поле email обязательно"
                elif not EMAIL_RE.match(email):
                    errors["email"] = "Некорректный формат email"
                role = str(body.get("role", "other"))
                if role not in ROLES:
                    errors["role"] = "Недопустимая роль. Допустимо: " + ", ".join(sorted(ROLES))
                if errors:
                    return self._send(400, {"error": "Ошибка валидации", "fields": errors})
                if any(x["email"] == email for x in users):
                    return self._send(409, {"error": "Пользователь с таким email уже существует", "field": "email"})
                new_id = DB["seq"]["user"]
                DB["seq"]["user"] += 1
                u = {"id": new_id, "name": name, "email": email, "role": role,
                     "status": str(body.get("status", "active")),
                     "city": str(body.get("city", "")).strip() or None,
                     "created_at": now(), "password": str(body.get("password", ""))}
                users.append(u)
                return self._send(201, public_user(u))
            if uid is None:
                return self._send(400, {"error": "Требуется id пользователя"})
            u = next((x for x in users if x["id"] == int(uid)), None)
            if u is None:
                return self._send(404, {"error": "Пользователь с id=%s не найден" % uid})
            if method == "PUT":
                for key in ("name", "email", "status", "city"):
                    if key in body:
                        u[key] = str(body[key]).strip()
                if "role" in body:
                    role = str(body["role"])
                    if role not in ROLES:
                        return self._send(400, {"error": "Недопустимая роль"})
                    u["role"] = role
                if "email" in body and not EMAIL_RE.match(u["email"]):
                    return self._send(400, {"error": "Некорректный формат email"})
                return self._send(200, public_user(u))
            if method == "DELETE":
                users.remove(u)
                return self._send(204)
        return self._send(405, {"error": "Метод не поддерживается"})

    def _api_mock_posts(self, method, path, qs, body):
        m = re.match(r"^/api/mock/posts(?:/(\d+))?$", path)
        if not m:
            return None
        with LOCK:
            posts = DB["posts"]
            pid = m.group(1)
            if method == "GET":
                if pid is not None:
                    p = next((x for x in posts if x["id"] == int(pid)), None)
                    if p is None:
                        return self._send(404, {"error": "Пост с id=%s не найден" % pid})
                    return self._send(200, p)
                res = posts
                if "userId" in qs:
                    res = [x for x in res if x["user_id"] == int(qs["userId"][0])]
                if "published" in qs:
                    want = qs["published"][0].lower() in ("1", "true")
                    res = [x for x in res if x["published"] == want]
                return self._send(200, res)
            if method == "POST":
                body = body or {}
                title = str(body.get("title", "")).strip()
                if not title:
                    return self._send(400, {"error": "Поле title обязательно", "field": "title"})
                try:
                    user_id = int(body.get("user_id", 0))
                except (TypeError, ValueError):
                    user_id = 0
                if not any(x["id"] == user_id for x in DB["users"]):
                    return self._send(404, {"error": "Пользователь user_id=%s не найден" % user_id})
                new_id = DB["seq"]["post"]
                DB["seq"]["post"] += 1
                p = {"id": new_id, "user_id": user_id, "title": title,
                     "published": bool(body.get("published", False)), "views": 0}
                posts.append(p)
                return self._send(201, p)
        return self._send(405, {"error": "Метод не поддерживается"})

    # --- маршрутизация ---
    def _route_api(self, method, path, qs, body):
        if path == "/api/health" or path == "/api/info":
            return self._send(200, {"app": "QA-Академия", "version": "1.0.0", "time": now(), "port": PORT})
        if path == "/api/progress":
            if method == "GET":
                with LOCK:
                    store = read_progress()
                    name = owner_name(store)
                    data = store["profiles"].get(name) or {"v": 1, "modules": {}}
                    write_progress(store)
                return self._send(200, {"owner": name, "data": data, "profiles": store["profiles"]})
            if method == "PUT":
                raw_name = str((body or {}).get("name", "")).strip()
                data = (body or {}).get("data")
                if not isinstance(data, dict):
                    return self._send(400, {"error": "Поле data должно быть объектом"})
                if raw_name and not NAME_RE.match(raw_name):
                    return self._send(400, {"error": "Некорректное имя профиля"})
                with LOCK:
                    store = read_progress()
                    # без имени пишем в единственный профиль владельца
                    name = raw_name or owner_name(store)
                    old = store["profiles"].get(name)
                    store["profiles"][name] = merge_progress(old, data)
                    blob = json.dumps(store, ensure_ascii=False)
                    if len(blob.encode("utf-8")) > MAX_PROGRESS:
                        return self._send(413, {"error": "Прогресс слишком большой"})
                    write_progress(store)
                return self._send(200, {"ok": True, "owner": name, "data": store["profiles"][name]})
            if method == "DELETE":
                name = qs.get("name", [""])[0].strip()
                with LOCK:
                    store = read_progress()
                    if name:
                        store["profiles"].pop(name, None)
                    else:  # сброс единственного профиля
                        store["profiles"][owner_name(store)] = {"v": 1, "modules": {}}
                    write_progress(store)
                return self._send(200, {"ok": True})
        if path == "/api/mock/login":
            if method != "POST":
                return self._send(405, {"error": "Только POST"})
            email = str((body or {}).get("email", ""))
            password = str((body or {}).get("password", ""))
            with LOCK:
                u = next((x for x in DB["users"] if x["email"] == email), None)
            if u is None or u["password"] != password:
                return self._send(401, {"error": "Неверный email или пароль"})
            return self._send(200, {"token": "tok_" + uuid.uuid4().hex[:16], "user": public_user(u)})
        if path == "/api/mock/reset":
            if method != "POST":
                return self._send(405, {"error": "Только POST"})
            with LOCK:
                DB.clear()
                DB.update(seed())
            return self._send(200, {"ok": True, "message": "Тестовые данные сброшены"})
        if path.startswith("/api/trainer"):
            return self._send(*trainer.route(method, path, qs, body))
        if path.startswith("/api/bugtrainer"):
            return self._send(*bugtrainer.route(method, path, qs, body))
        if path.startswith("/api/httptrainer"):
            return self._send(*httptrainer.route(method, path, qs, body))
        if path.startswith("/api/designtrainer"):
            return self._send(*designtrainer.route(method, path, qs, body))
        for handler_fn in (self._api_mock_users, self._api_mock_posts):
            res = handler_fn(method, path, qs, body)
            if res is not None:
                return res
        return self._send(404, {"error": "Эндпоинт не найден: " + path})

    # --- HTTP-методы ---
    def do_OPTIONS(self):
        self._send(204)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            return self._route_api("GET", parsed.path, parse_qs(parsed.query), None)
        if parsed.path in ("/", "/index.html"):
            parsed = parsed._replace(path="/index.html")
        return self._serve_static(parsed.path)

    def do_POST(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send(404, {"error": "Не найдено"})
        clen = self.headers.get("Content-Length")
        body = {}
        if clen and clen != "0":
            try:
                body = self._read_json()
            except ValueError as e:
                return self._send(400, {"error": str(e)})
        return self._route_api("POST", parsed.path, parse_qs(parsed.query), body)

    def do_PUT(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send(404, {"error": "Не найдено"})
        clen = self.headers.get("Content-Length")
        body = {}
        if clen and clen != "0":
            try:
                body = self._read_json()
            except ValueError as e:
                return self._send(400, {"error": str(e)})
        return self._route_api("PUT", parsed.path, parse_qs(parsed.query), body)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return self._send(404, {"error": "Не найдено"})
        return self._route_api("DELETE", parsed.path, parse_qs(parsed.query), None)


def posix_path(p):
    import posixpath
    clean = posixpath.normpath(unquote(p).replace('\\', '/')).lstrip('/')
    if clean.startswith('..') or '..' in clean.split('/'):
        return None
    return clean


def lan_ip():
    """LAN-адрес для подсказки в консоли: сначала физический интерфейс, иначе UDP-трюк.
    UDP-трюк один врёт при активном VPN (отдаёт адрес туннеля вида 198.18.x.x)."""
    import subprocess
    for iface in ("en1", "en0", "en2"):
        try:
            out = subprocess.run(["ipconfig", "getifaddr", iface], capture_output=True,
                                 text=True, timeout=3).stdout.strip()
            if out and out.count(".") == 3 and not out.startswith(("198.18.", "127.")):
                return out
        except Exception:
            pass
    try:
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    # Порт может быть занят (другим приложением или второй копией) — берём первый свободный
    srv, port = None, PORT
    for candidate in range(PORT, PORT + 11):
        try:
            srv = ThreadingHTTPServer((HOST, candidate), Handler)
            port = candidate
            break
        except OSError:
            continue
    if srv is None:
        print("Не нашёл свободный порт в диапазоне %d-%d. Задайте свой: QA_PORT=9000 python3 server.py" % (PORT, PORT + 10))
        return
    ip = lan_ip()
    print("=" * 58)
    print("  QA-Академия запущена")
    print("  Локально:   http://localhost:%d" % port)
    if ip:
        print("  iPhone/iPad: http://%s:%d   (та же Wi-Fi сеть)" % (ip, port))
    print("  Остановка: Ctrl+C")
    print("=" * 58)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nОстановлено.")


if __name__ == "__main__":
    main()
