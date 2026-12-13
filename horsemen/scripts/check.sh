#!/bin/sh
# Offline shape check for a v3 master folder or its selected child.
root=${1-.}
case "$root" in -*) root=./$root ;; esac
if [ "$#" -gt 1 ] || [ ! -r "$root" ] || ! CDPATH='' cd "$root"; then
  echo "Usage: sh check.sh [workspace-or-child-path]" >&2
  exit 2
fi
export LC_ALL=C
status=0
echo "Basic v3 record check. Run horsemen check (Python CLI) for deep checks of content, links, tools and assets."

check() {
  if [ ! -f "$1" ]; then
    echo "missing  $1"
    status=1
    return
  fi
  awk -v required="$2" '
    function problem(message) {
      print "format   " FILENAME ": " message
      bad = 1
    }
    function valid(day,   y,m,d,leap,limit) {
      if (day !~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/) return 0
      y = substr(day,1,4)+0; m = substr(day,6,2)+0; d = substr(day,9,2)+0
      leap = (y%4 == 0 && (y%100 != 0 || y%400 == 0))
      limit = (m == 2 ? 28+leap : (m == 4 || m == 6 || m == 9 || m == 11) ? 30 : 31)
      return y > 0 && m >= 1 && m <= 12 && d >= 1 && d <= limit
    }
    { sub(/[[:space:]]+$/, "") }
    /^ ? ? ?(```|~~~)/ {
      sub(/^ +/, "")
      if (!fence) {
        match($0, /^(`+|~+)/)
        fence = substr($0, 1, RLENGTH)
      } else if (index($0, fence) == 1 && /^(`+|~+)$/) fence = ""
      next
    }
    fence { next }
    /^# [^ ]/ { title = 1 }
    /^## / {
      heading = substr($0, 4)
      seen[heading] = 1
      if (FILENAME == "PROGRESS.md") {
        if (heading ~ /^(Shipping|Next|Backlog|Shipped)$/) {
          if (!legacy++) print "legacy   PROGRESS.md: run horsemen migrate"
          bad = 1
        } else if (!valid(heading)) problem("line " NR ": expected ## YYYY-MM-DD")
        else {
          if (days[heading]++) problem("line " NR ": duplicate " heading "; merge this day")
          else if (previous && previous < heading) problem("line " NR ": put days newest first")
          previous = heading
        }
      }
      if (FILENAME == "DECISIONS.md" && valid($2) && $3 == "—" && NF >= 4) choice = 1
    }
    END {
      if (!title) problem("missing # title")
      n = split(required, headings, /[|]/)
      for (i = 1; i <= n; i++)
        if (headings[i] != "" && !(headings[i] in seen)) problem("missing ## " headings[i])
      if (FILENAME == "PROGRESS.md" && !previous) problem("missing ## YYYY-MM-DD")
      if (FILENAME == "DECISIONS.md" && !choice) problem("missing ## YYYY-MM-DD — choice")
      if (bad) exit 1
    }' "$1" || status=1
}

check VISION.md "Who we serve|The future we want|Our mission|What we choose"
check ANATOMY.md "Stack|Map|How it connects|Run|Accounts|Sources"
check BINARY.md "Assets"

# Any surviving workspace marker lets us diagnose missing peers.
if [ -f .horsemen/workspace.json ] || [ -f .horsemen/rollup.md ] ||
   { [ -f AGENTS.md ] && grep -Eq '^<!-- horsemen:(start|end) -->' AGENTS.md; }; then
  for file in .horsemen/workspace.json .horsemen/rollup.md AGENTS.md; do
    if [ ! -f "$file" ]; then
      echo "missing  $file: run horsemen in the master folder"
      status=1
    fi
  done
  if [ -f AGENTS.md ] && ! awk '
    { sub(/\r$/, "") }
    $0 == "<!-- horsemen:start -->" { starts++; inside=1 }
    $0 == "<!-- horsemen:end -->" { ends++; inside=0 }
    inside && index($0, ".horsemen/rollup.md") { rollup=1 }
    END { exit !(starts == 1 && ends == 1 && !inside && rollup) }
  ' AGENTS.md; then
    echo "format   AGENTS.md: expected one <!-- horsemen:start --> to <!-- horsemen:end --> block with .horsemen/rollup.md"
    status=1
  fi
else
  check DESIGN.md "Overview|Colors|Typography|Layout|Components|Do's and Don'ts|Versions|Surface map"
  check PROGRESS.md ""
  check FEATURES.md "Start|Features"
  check README.md "Quick start|Explore|Contributing|License"
  check CHANGELOG.md "Unreleased"
  if [ -f DECISIONS.md ]; then check DECISIONS.md ""; fi
fi

for file in USAGE.md TASTE.md BRAIN.md STRUCTURE.md TECHSTACK.md STATUS.md; do
  if [ -f "$file" ]; then
    if [ "$(head -n 1 "$file")" = '<!-- horsemen: compatibility pointer -->' ]; then continue; fi
    echo "legacy   $file: run horsemen migrate"
    status=1
  fi
done
exit "$status"
