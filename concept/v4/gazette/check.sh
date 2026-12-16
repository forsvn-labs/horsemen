#!/bin/sh
# Run against the local prototype in a separate browser session.
set -eu
browser() { agent-browser --session gazette-check "$@"; }
trap 'browser close' EXIT
products=$(node -e 'global.window=global;require("../data/workspace.js");console.log(HORSEMEN_DATA.products.map(p=>"?p="+p.id).join(" "))')
for width in 1440 390; do
  browser set viewport "$width" 900
  for query in '' $products; do
    browser open "http://127.0.0.1:8899/horsemen/concept/v4/gazette/$query"
    browser eval '(()=>{
      const p=Press.current(), products=p?[p]:Press.DATA.products
      const ids=products.flatMap(x=>Press.items(x,"gazette"))
      const buttons=[...document.querySelectorAll("[data-read]")]
      const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
      assert(ids.length && ids.slice().sort().join()===buttons.map(b=>b.dataset.read).sort().join(),"story ids")
      assert(document.documentElement.scrollWidth<=innerWidth,"overflow")
      assert(document.querySelectorAll("article figure").length===ids.length,"art")
      const model=new Set(ids.filter(Press.isRead))
      function check(){
        assert(buttons.every(b=>b.getAttribute("aria-pressed")===String(model.has(b.dataset.read))),"read state")
        assert(+document.querySelector("[data-count]").textContent===ids.length-model.size,"count")
      }
      check()
      for(const b of [buttons[0],buttons.at(-1),buttons[0]]){
        const id=b.dataset.read
        if(!model.delete(id))model.add(id)
        b.click()
        check()
      }
      document.querySelector("#all").click()
      ids.forEach(id=>model.add(id))
      check()
      document.querySelectorAll(".row details").forEach(d=>d.open=true)
      assert(document.documentElement.scrollWidth<=innerWidth,"expanded stories overflow")
      return ids.length+" stories passed at "+innerWidth
    })()'
    browser reload
    browser eval 'if(document.querySelector("[data-read][aria-pressed=false]"))throw Error("reload");Press.markAll([...document.querySelectorAll("[data-read]")].map(b=>b.dataset.read),false)'
  done
done
