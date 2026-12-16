#!/bin/sh
# Optional frame output directory. Use an absolute path.
set -eu
cd "$(dirname "$0")"
export AGENT_BROWSER_SESSION="promo-$$"
trap 'agent-browser close >/dev/null 2>&1 || true' EXIT
frame() {
  agent-browser wait 120 >/dev/null
  if [ -n "${1:-}" ]; then agent-browser screenshot "$1.png" >/dev/null; fi
}
out=${1:-}
if [ -n "$out" ]; then mkdir -p "$out"; fi
for mode in normal reduced; do
  for width in 1440 390; do
    height=900
    if [ "$width" = 390 ]; then height=844; fi
    agent-browser set viewport "$width" "$height"
    if [ "$mode" = reduced ]; then agent-browser set media reduced-motion; fi
    agent-browser open "${PRESS_URL:-http://127.0.0.1:8899/horsemen/concept/v4}/promo/"
    agent-browser eval "if (!document.querySelector('.stage') || document.documentElement.scrollWidth > innerWidth ||
      matchMedia('(prefers-reduced-motion: reduce)').matches !== ('$mode' === 'reduced') ||
      (getComputedStyle(document.querySelector('.stage')).position === 'sticky') !== ('$mode' === 'normal')) throw Error('Layout or motion mode')"
    for step in 0 24 48 61 74 100; do
      agent-browser eval "(() => {const el=document.querySelector('.change'), h=document.querySelector('header').offsetHeight;
        scrollTo(0,el.offsetTop-h+(el.offsetHeight-innerHeight+h)*$step/100)})()"
      frame "${out:+$out/$mode-$width-$step}"
      if [ "$mode" = normal ]; then
        agent-browser eval "if ($step === 0 && +getComputedStyle(document.querySelector('pre span')).opacity < .99 ||
          $step === 48 && +getComputedStyle(document.querySelector('#print h3')).opacity < .99 ||
          $step === 100 && (document.querySelectorAll('.fan article').length !== 5 || [...document.querySelectorAll('.fan article')].some(el => {const r=el.getBoundingClientRect();return r.left<0 || r.right>innerWidth || r.top<document.querySelector('header').offsetHeight || r.bottom>innerHeight}))) throw Error('Story frame')"
      fi
    done
    agent-browser eval 'document.querySelector("#demo").scrollIntoView()'
    for action in first all reset; do
      agent-browser eval "document.querySelector('$([ "$action" = first ] && echo '#stories button' || echo '#all')').click()"
      frame "${out:+$out/$mode-$width-$action}"
      agent-browser eval "if (document.querySelector('output').textContent.trim() !== ({first:'3 unread',all:'You are current',reset:'4 unread'})['$action']) throw Error('Read count')"
    done
  done
done
