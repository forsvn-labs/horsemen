#!/bin/sh
# Check a project's Horsemen records against the word budgets.
# Usage: sh check.sh [project-root]   Exit 1 if a problem is found.
root="${1:-.}"
status=0

budget() {
  case "$1" in
    VISION.md) echo 300 ;;
    USAGE.md) echo 800 ;;
    PROGRESS.md) echo 600 ;;
    ANATOMY.md) echo 800 ;;
  esac
}

for f in VISION.md USAGE.md PROGRESS.md ANATOMY.md; do
  path="$root/$f"
  if [ ! -f "$path" ]; then
    echo "missing  $f"
    status=1
    continue
  fi
  # Words outside closed ``` or ~~~ fences: diagrams do not count; an unclosed fence does.
  words=$(awk '{ l[NR] = $0 }
    function fence(s) { if (s ~ /^ ? ? ?```/) return "```"; if (s ~ /^ ? ? ?~~~/) return "~~~"; return "" }
    END { i = 1
      while (i <= NR) {
        f = fence(l[i]); e = 0
        if (f != "") for (j = i + 1; j <= NR; j++) if (fence(l[j]) == f) { e = j; break }
        if (e) { i = e + 1; continue }
        print l[i]; i++ } }' "$path" | wc -w | tr -d ' ')
  max=$(budget "$f")
  if [ "$words" -gt "$max" ]; then
    echo "over     $f: $words words (budget $max)"
    status=1
  else
    echo "ok       $f: $words/$max words"
  fi
done

for f in BRAIN.md STRUCTURE.md TECHSTACK.md STATUS.md; do
  if [ -f "$root/$f" ]; then
    echo "legacy   $f: run horsemen migrate"
    status=1
  fi
done

if [ -f "$root/PROGRESS.md" ]; then
  shipped=$(awk '/^## Shipped/{s=1;next} /^## /{s=0} s&&/^- /{n++} END{print n+0}' "$root/PROGRESS.md")
  if [ "$shipped" -gt 10 ]; then
    echo "over     PROGRESS.md: $shipped Shipped items (keep 10; move older ones to CHANGELOG.md)"
    status=1
  fi
fi

exit $status
