#!/usr/bin/env bash
# Собирает standalone-архив QA-Академии из текущего коммита и (по возможности) публикует релиз.
#   scripts/release.sh 1.1.0
# Архив собирается через `git archive HEAD`, поэтому личный прогресс, логи и .git
# в него попасть не могут в принципе — в архив идёт ровно то, что в репозитории.
set -euo pipefail
cd "$(dirname "$0")/.."

VER="${1:-}"
if [ -z "$VER" ]; then
  echo "Использование: scripts/release.sh <версия>   например: scripts/release.sh 1.1.0"
  exit 1
fi
TAG="v$VER"

if ! git diff-index --quiet HEAD --; then
  echo "Есть незакоммиченные изменения. Сначала: git add -A && git commit -m \"...\""
  exit 1
fi

echo "→ тег $TAG"
git tag -a "$TAG" -m "QA-Академия $VER" 2>/dev/null || echo "  тег $TAG уже существует — пересобираю архив"

TMP="$(mktemp -d)"
mkdir -p "$TMP/qa-academy"
git archive HEAD | tar -x -C "$TMP/qa-academy"

OUT="$HOME/Downloads/qa-academy-standalone-$VER.zip"
rm -f "$OUT"
( cd "$TMP" && zip -qr "$OUT" qa-academy )
rm -rf "$TMP"

echo "→ архив: $OUT ($(du -h "$OUT" | cut -f1))"

if command -v gh >/dev/null 2>&1; then
  if gh release create "$TAG" "$OUT" \
      --title "QA-Академия $VER — standalone" \
      --notes "Готовый архив для локального запуска: распакуйте и выполните ./start.sh (macOS/Linux) или start.bat (Windows). Зависимостей нет, нужен только Python 3.9+." 2>/dev/null; then
    echo "→ релиз опубликован"
  else
    echo "→ релиз $TAG уже есть или gh не авторизован: загрузите архив вручную"
  fi
else
  echo "→ gh не найден: загрузите архив в релиз вручную"
fi

echo "Готово. Не забудьте: git push origin main --tags"
