#!/usr/bin/env bash
# QA-Академия — запуск одной командой: ./start.sh
set -u
cd "$(dirname "$0")" || exit 1

PY=""
for candidate in python3 python; do
  if command -v "$candidate" >/dev/null 2>&1; then
    if "$candidate" -c "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)" 2>/dev/null; then
      PY="$candidate"
      break
    fi
  fi
done

if [ -z "$PY" ]; then
  echo "Не найден Python 3.9 или новее."
  echo "macOS:  brew install python3  (или https://www.python.org/downloads/)"
  echo "Debian: sudo apt install python3"
  exit 1
fi

PORT="${QA_PORT:-8787}"
OPEN_URL="http://localhost:$PORT"

# открыть браузер, когда сервер уже поднялся (не критично, если не сработает)
(
  sleep 2
  if command -v open >/dev/null 2>&1; then open "$OPEN_URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$OPEN_URL"
  fi
) >/dev/null 2>&1 &

echo "Запускаю QA-Академию (Python: $("$PY" -V 2>&1))…"
exec "$PY" server.py "$@"
