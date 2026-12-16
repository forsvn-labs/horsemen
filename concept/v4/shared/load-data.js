/* Loads the private workspace (data/, git-ignored) or, with ?demo or when data/ is missing, the fictional Farm sample. */
(function () {
  var demo = new URLSearchParams(location.search).has('demo');
  if (!demo) document.write('<script src="../data/workspace.js"><\/script>');
  document.write('<script>if(!window.HORSEMEN_DATA){window.HORSEMEN_DEMO=true;document.write(\'<script src="../sample/workspace.js"><\\/script>\')}<\/script>');
})();
