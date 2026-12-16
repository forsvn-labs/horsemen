#!/bin/sh
set -eu
url=http://127.0.0.1:8899/horsemen/concept/v4/magazine/
browser() { agent-browser --session press-mag-test "$@"; }
trap 'browser close' EXIT
cd "$(dirname "$0")"
issues=$(node -e 'global.window=global; require("../data/workspace"); console.log(HORSEMEN_DATA.products.map(p=>p.id).join(" "))')
for width in 1440 390; do
  browser set viewport "$width" 900
  for id in '' $issues; do
    browser open "${url}?p=$id" >/dev/null
    browser eval 'document.fonts.ready.then(() => {
      const assert = ok => { if (!ok) throw new Error(location.href) }
      const p = Press.current()
      assert(document.documentElement.scrollWidth <= innerWidth)
      if (!p) return assert(document.querySelectorAll(".rack a").length === Press.DATA.products.length)
      const ids = Press.items(p, "magazine")
      assert(document.querySelectorAll("article").length === ids.length)
      assert(document.querySelectorAll(".swatch").length === (p.records.DESIGN.match(/^ +[\w-]+: +"#[a-f0-9]+"/gmi)||[]).length)
      const read = document.querySelector("article button")
      read.click()
      assert(read.ariaPressed === "true" && document.querySelector(".toc .done"))
      document.querySelector("#all").click()
      assert(ids.every(Press.isRead) && document.querySelectorAll("article.done").length === ids.length)
      Press.markAll(ids,false)
      return [innerWidth,p.id,ids.length]
    })'
  done
done
