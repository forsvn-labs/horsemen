#!/bin/sh
set -eu
url=http://127.0.0.1:8899/horsemen/concept/v4/magazine/
browser() { agent-browser --session press-mag-test "$@"; }
trap 'browser close' EXIT
cd "$(dirname "$0")"
node --check app.js
for width in 1440 390; do
  browser set viewport "$width" 900
  for mode in '' demo; do
    if [ "$mode" = demo ] && [ ! -f ../sample/workspace.js ]; then echo "Sample pending"; continue; fi
    browser open "${url}?${mode}" >/dev/null
    browser eval 'document.fonts.ready.then(() => {
      const covers = [...document.querySelectorAll(".rack .cover")]
      if (!covers.length || covers.length !== Press.DATA.products.length || document.documentElement.scrollWidth > innerWidth)
        throw Error("Newsstand layout")
      Press.DATA.products.forEach((p,i) => {
        if (Press.shotFor(p,"") && !covers[i].querySelector("img")) throw Error(p.id)
      })
    })'
    issues=$(browser eval 'Press.DATA.products.map(p=>Press.href("magazine",p.id).split("?")[1]).join(" ")' | tr -d '"')
    for query in $issues; do
      browser open "${url}?${query}" >/dev/null
      browser eval 'document.fonts.ready.then(async () => {
        const p = Press.current(), ids = Press.items(p, "magazine")
        const assert = (ok,msg) => { if (!ok) throw Error(location.href+" "+msg) }
        const articles = [...document.querySelectorAll("article")]
        assert(document.documentElement.scrollWidth <= innerWidth, "overflow")
        assert(document.querySelectorAll("[data-vt=product-name]").length === 1,"issue masthead")
        const open = document.querySelector("#open"), contents = document.querySelector("#contents")
        assert(open.ariaExpanded === "false" && contents.inert,"closed")
        assert(getComputedStyle(contents).visibility === "hidden","contents exposed")
        scrollTo(0,70)
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        assert(open.ariaExpanded === "true","scroll to open")
        scrollTo(0,0)
        open.click()
        assert(contents.inert,"close")
        open.click()
        assert(open.ariaExpanded === "true" && !contents.inert && document.querySelector(".front").inert,"open")
        if (p.shots?.length > 1 && articles.length)
          assert(document.querySelector(".cover img").src !== articles[0].querySelector("figure img").src,"repeated cover")
        const swatches = (p.records?.DESIGN || "").match(/^ +[\w-]+: +"#[a-f0-9]+"/gmi) || []
        assert(document.querySelectorAll(".swatch").length === swatches.length,"swatches")
        assert(articles.length === ids.length && new Set(ids).size === ids.length,"count")
        assert(document.querySelector(".strap a").getAttribute("href") === Press.href("magazine"),"back")
        assert(document.querySelector("#continue > a:last-child").getAttribute("href") === Press.href("gazette",p.id),"next medium")
        for (const a of document.querySelectorAll("main a[href^=\"#\"]"))
          if(a.hash) assert(document.getElementById(decodeURIComponent(a.hash.slice(1))),a.hash)
        articles.forEach((a,i) => {
          assert(a.id === ids[i] && document.querySelectorAll(".toc a")[i].hash === "#"+ids[i],"anchor")
          if (i && p.shots?.length > 1) {
            const last = [...articles[i-1].querySelectorAll("figure img")].map(img => img.src)
            assert([...a.querySelectorAll("figure img")].every(img => !last.includes(img.src)),"repeated shot "+i)
          }
          const captions = [...a.querySelectorAll("figcaption a")].map(link => link.textContent)
          assert(new Set(captions).size === captions.length,"duplicate diptych")
          const b = a.querySelector("button")
          assert(b.offsetHeight >= 40 && b.offsetWidth >= 40,"hit area")
          if (Press.shotFor(p,"")) assert(a.querySelector("figure img[loading=lazy]") && a.querySelector("figcaption a"),"shot")
          else if (!p.images?.length && Press.terminal(p)) assert(a.querySelector("pre.terminal"),"terminal")
        })
        await Promise.all([...document.querySelectorAll("main img")].map(img => {
          img.loading = "eager"
          return img.decode().catch(()=>assert(false,img.src))
        }))
        if (ids.length) {
          Press.markAll(ids,false)
          const read = articles[0].querySelector("button")
          read.click()
          assert(read.ariaPressed === "true" && document.querySelector(".toc .done path"),"read")
          document.querySelector(".press-toast button").click()
          assert(read.ariaPressed === "false" && read.textContent === "Mark read" && !document.querySelector(".toc .done"),"undo")
          document.querySelector("#all").click()
          assert(ids.every(Press.isRead) && document.querySelectorAll("article.done").length === ids.length,"all")
          Press.markAll(ids,false)
        }
        scrollTo(0,document.body.scrollHeight)
        const bottom = document.querySelector("#continue").getBoundingClientRect().bottom
        assert(bottom <= (innerWidth <= 720 ? document.querySelector(".press-tabs").getBoundingClientRect().top : innerHeight),"footer")
        return [innerWidth,p.id,ids.length,p.shots?.length || 0].join(" ")
      })'
    done
  done
done
