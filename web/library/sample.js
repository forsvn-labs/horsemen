if (new URLSearchParams(location.search).has('demo') || window.HORSEMEN_DEMO) {
  window.HORSEMEN_DEMO = true;
  document.write('<script src="../press/sample/workspace.js"><\/script>');
} else if (!window.HORSEMEN_DATA) {  // Never show the sample in place of a workspace that failed.
  window.HORSEMEN_FAILED = true;
  window.HORSEMEN_DATA = { workspace: { id: '', name: 'Library', owner: '', records: {}, paths: {} }, products: [], imageRoot: '' };
}
