/* Runs after the workspace script. Without workspace data, load the fictional sample. */
if (!window.HORSEMEN_DATA) {
  window.HORSEMEN_DEMO = true;
  document.write('<script src="../sample/workspace.js"><\/script>');
}
