/* Load the workspace from the local server. With ?demo, or when no workspace answers, sample.js loads the fictional Farm. */
if (!new URLSearchParams(location.search).has('demo')) document.write('<script src="../press/data/workspace.js"><\/script>');
document.write('<script src="sample.js"><\/script>');
