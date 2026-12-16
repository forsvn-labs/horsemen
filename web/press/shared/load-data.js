/* Load the workspace from the local Press server. With ?demo, or when no workspace answers, load-sample.js shows the fictional Farm. */
(function () {
  if (!new URLSearchParams(location.search).has('demo')) document.write('<script src="../data/workspace.js"><\/script>');
  document.write('<script src="../shared/load-sample.js"><\/script>');
})();
