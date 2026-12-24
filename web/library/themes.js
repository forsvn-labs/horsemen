/* The wardrobe. Each theme is one stylesheet and an optional script in themes/<id>. A script calls
   Library.wear(id, {home, project, cover, mount}). Every hook is optional: without one, the default page shows. */
(function (root) {
  root.LIBRARY_THEMES = [
    { id: 'gazette',     name: 'Gazette',     about: 'A broadsheet with today’s news from every project' },
    { id: 'manifesto',   name: 'Manifesto',   about: 'Constructivist posters in red, black and cream' },
    { id: 'magazine',    name: 'Magazine',    about: 'A glossy issue with cover lines and wide margins' },
    { id: 'diary',       name: 'Diary',       about: 'A ruled notebook with tape, photos and sticky notes' },
    { id: 'blueprint',   name: 'Blueprint',   about: 'A cyanotype plan where each project is a room' },
    { id: 'transit',     name: 'Transit',     about: 'A metro map: projects are lines, documents are stations' },
    { id: 'cartridge',   name: 'Cartridge',   about: 'A handheld game world you walk through' },
    { id: 'teletext',    name: 'Teletext',    about: 'Numbered pages on a 1980s television' },
    { id: 'codex',       name: 'Codex',       about: 'An illuminated manuscript on vellum' },
    { id: 'observatory', name: 'Observatory', about: 'A star chart: projects are constellations' },
    { id: 'dossier',     name: 'Dossier',     about: 'Case files with tabs, stamps and paper clips' },
    { id: 'fieldguide',  name: 'Field Guide', about: 'Botanical plates that grow from each project’s records' },
  ];
  /* Mix: each document in the theme that suits its job. */
  root.LIBRARY_MIX = { home: 'gazette', project: 'magazine', vision: 'manifesto', progress: 'diary', features: 'fieldguide', anatomy: 'blueprint',
                       binary: 'dossier', design: 'magazine', decisions: 'codex', readme: 'transit', changelog: 'gazette' };
})(globalThis);
