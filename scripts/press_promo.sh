#!/bin/sh
# Refresh the promo gallery from the fictional Farm demo. Start `horsemen press --demo` first.
# Set PRESS_URL to use another port.
set -eu
cd "$(dirname "$0")/../web/press/promo"
base=${PRESS_URL:-http://127.0.0.1:8788/press}
export AGENT_BROWSER_SESSION="press-capture-$$"
tmp=$(mktemp -d)
trap 'agent-browser close >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
mkdir -p shots
capture() {
  agent-browser open "${base%/}/$2"
  # Never publish a capture if a page still uses the private loader.
  agent-browser eval 'if (!window.HORSEMEN_DEMO || Press.DATA.workspace.id !== "farm" ||
    Press.DATA.products.map(p => p.id).join() !== "pear,orchard,hive,barn,silo" ||
    !document.querySelector("#app")?.innerText.trim() ||
    (location.search.includes("p=pear") && Press.current()?.id !== "pear"))
    throw Error("Expected the Farm demo"); document.fonts.ready.then(() => document.title)'
  agent-browser wait 800 >/dev/null
  agent-browser screenshot "$tmp/$1.png"
  if command -v cwebp >/dev/null; then
    cwebp -quiet -q 90 -sharp_yuv "$tmp/$1.png" -o "$tmp/$1.webp"
  elif command -v sips >/dev/null && sips -s format webp "$tmp/$1.png" --out "$tmp/$1.webp" >/dev/null 2>&1; then
    :
  else
    echo "Install cwebp to encode the gallery images." >&2
    exit 1
  fi
}
agent-browser set viewport 1440 900
capture home 'home/?demo'
capture morning 'gazette/?demo'
for medium in gazette manifesto diary blueprint magazine; do
  capture "$medium" "$medium/?demo&p=pear"
done
agent-browser set viewport 390 844
capture phone 'diary/?demo&p=pear'
mv "$tmp"/*.webp shots/
