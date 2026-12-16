#!/bin/sh
# Run from the Gazette directory against the local prototype.
set -eu
cd "$(dirname "$0")"
browser() { agent-browser --session gazette-check "$@"; }
trap 'browser close' EXIT
base=http://127.0.0.1:8899/horsemen/concept/v4/gazette/
queries=''
for source in data sample; do
  [ -f "../$source/workspace.js" ] || continue
  queries="$queries $(node -e '
    global.window=global
    require("../"+process.argv[1]+"/workspace.js")
    const demo=process.argv[1]==="sample"?"demo":""
    console.log(["?"+demo,...HORSEMEN_DATA.products.map(p=>"?p="+encodeURIComponent(p.id)+(demo?"&demo":""))].join(" "))
  ' "$source")"
done
test -n "$queries"
for width in 1440 390; do
  browser set viewport "$width" 900
  for query in $queries; do
    browser open "$base$query"
    browser eval '(async ()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const p=Press.current(), products=p?[p]:Press.DATA.products
      const ids=products.flatMap(x=>Press.items(x,"gazette"))
      const buttons=[...document.querySelectorAll("[data-read]")]
      const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
      assert(products.length && (!location.search.includes("demo") || Press.demo),"data")
      assert(document.querySelectorAll("[data-vt=product-name]").length===Number(!!p),"masthead transition")
      assert(getComputedStyle(document.querySelector("h1")).animationName==="impression","press run")
      assert(buttons.every(b=>b.closest("article").querySelector("h3 .pencil path")),"pencil lines")
      assert([...document.querySelectorAll(".photo")].every(f=>f.querySelector(".color-proof")),"color proof")
      assert(ids.slice().sort().join()===buttons.map(b=>b.dataset.read).sort().join(),"story ids")
      assert(document.documentElement.scrollWidth<=innerWidth,"overflow")
      assert(document.querySelectorAll("article figure").length===ids.length,"art")
      const links=[...document.querySelectorAll("[data-story]")]
      assert(links.length===ids.length,"index")
      for(const link of links){
        const id=decodeURIComponent(link.hash.slice(1))
        assert(document.querySelectorAll("article#"+CSS.escape(id)).length===1,"unique anchor")
        link.click()
        assert(decodeURIComponent(location.hash.slice(1))===id,"jump")
      }
      for(const a of document.querySelectorAll("main a[href^=\"#\"]:not([data-story])")){
        if(a.closest(".proof,.body,blockquote,.notices,.status p"))continue
        assert(document.getElementById(decodeURIComponent(a.hash.slice(1))),"missing target "+a.hash)
        a.click()
      }
      for(const x of products)for(const d of Press.diary(x).filter(d=>!Press.empty(d.shipped))){
        const el=document.getElementById(Press.itemId(x.id,"gazette",d.date))
        const text=[d.shipped,d.proof,d.people].join("\n")
        const shot=Press.shotFor(x,text)||Press.shotFor(x,text,"phone")
        if(shot){
          const img=el.querySelector(".photo img")
          assert(img?.getAttribute("src")===shot.src && img.alt && img.loading==="lazy","photo")
          assert(el.querySelector("figcaption a").href===new URL(shot.url).href,"credit")
        }else if(!x.images?.length)assert(el.querySelector(Press.terminal(x)?".wire":"figure svg"),"fallback")
      }
      const model=new Set(ids.filter(Press.isRead))
      function check(){
        assert(buttons.every(b=>b.getAttribute("aria-pressed")===String(model.has(b.dataset.read)) &&
          b.innerText.toLowerCase()===(model.has(b.dataset.read)?"read":"mark read") &&
          b.offsetWidth>=40 && b.offsetHeight>=40),"read state")
        assert(links.every(a=>a.dataset.state===(model.has(a.dataset.story)?"Read":"Unread")),"index state")
        assert(+document.querySelector("[data-count]").textContent===ids.length-model.size,"count")
        const next=Press.queue("gazette")[0]
        assert((document.querySelector("footer [data-next]")?.dataset.next)===next,"queue")
        assert(document.querySelector("footer a.to-medium").getAttribute("href")===Press.href("manifesto",p?.id),"manifesto")
        if(p)assert(document.querySelector(".band a").getAttribute("href")===Press.href("gazette"),"back")
      }
      check()
      for(const b of [buttons[0],buttons.at(-1)].filter(Boolean)){
        const id=b.dataset.read
        if(!model.delete(id))model.add(id)
        b.click()
        check()
        document.querySelector(".press-toast button").click()
        if(!model.delete(id))model.add(id)
        check()
      }
      document.querySelector("#all").click()
      ids.forEach(id=>model.add(id))
      check()
      document.querySelectorAll("main details").forEach(d=>d.open=true)
      await Promise.all([...document.querySelectorAll(".photo img")].map(img=>{img.loading="eager";return img.decode()}))
      assert(document.documentElement.scrollWidth<=innerWidth,"expanded overflow")
      scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})
      if(innerWidth===390)assert(document.querySelector("footer").getBoundingClientRect().bottom<=document.querySelector(".press-tabs").getBoundingClientRect().top,"bottom tabs")
      return ids.length+" stories passed at "+innerWidth
    })()'
    browser reload
    browser eval 'if(document.querySelector("[data-read][aria-pressed=false]"))throw Error("reload");Press.markAll([...document.querySelectorAll("[data-read]")].map(b=>b.dataset.read),false)'
  done
done
browser set media reduced-motion
browser open "$base"
browser eval '(async ()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const lead=document.querySelector(".lead")
  if(getComputedStyle(document.querySelector("h1")).animationName!=="none")throw Error("press motion")
  if(!lead)return
  lead.querySelector("[data-read]").click()
  const path=lead.querySelector(".pencil path")
  if(getComputedStyle(path).transitionDuration!=="0s" || parseFloat(getComputedStyle(path).strokeDashoffset)!==0)throw Error("pencil motion")
  const proof=lead.querySelector(".color-proof")
  if(proof && getComputedStyle(proof).clipPath!=="none")throw Error("color motion")
  return "Reduced motion passed"
})()'
