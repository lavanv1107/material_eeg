// the sessions this page can run; which one is set by data-session on <html> (the
// desktop app and session1/ use 1, session2/ uses 2; make_online.py sets it)
window.SESSIONS = {
  1: {
    key: "session1", // localStorage key and file names
    number: 1,
    // two arranging parts, order counterbalanced: odd ids silhouettes first
    parts: (id) => (Number(id) % 2 ? ["silhouettes", "crops"] : ["crops", "silhouettes"]),
    tutorial: true, // the animations before the first part
  },
  2: {
    key: "session2",
    number: 2,
    parts: () => ["objects", "ratings"], // arrange the whole objects, then rate each one
    tutorial: false,
    requires: "session1", // opens only once session 1 is finished in this browser
  },
};
window.SESSION = window.SESSIONS[document.documentElement.dataset.session || 1];

// the five rating scales of session 2, in this order on screen; each 1..5. info is
// shown when hovering the (i) next to the title; its examples are kept away from the
// objects in the study so they do not suggest answers
window.SCALES = [
  {
    name: "glossiness", title: "Glossiness", low: "Matte", high: "Glossy",
    info: "How shiny the surface looks. Glossy surfaces show bright highlights and reflections, like a polished car. Matte surfaces look dull, like paper or chalk.",
  },
  {
    name: "translucency", title: "Translucency", low: "Opaque", high: "Translucent",
    info: "How much light seems to pass into or through the material. Translucent materials glow when light shines through them, like frosted glass or wax. Opaque materials let no light through, like cardboard or metal.",
  },
  {
    name: "smoothness", title: "Smoothness", low: "Rough", high: "Smooth",
    info: "How the surface would feel if you ran your finger over it. Smooth surfaces are even, like glass. Rough surfaces are bumpy or gritty, like sandpaper or brick.",
  },
  {
    name: "hardness", title: "Hardness", low: "Soft", high: "Hard",
    info: "How the object would feel if you pressed it. Hard objects do not give way, like metal or glass. Soft objects squash or bend, like a sponge or a pillow.",
  },
  {
    name: "edibility", title: "Edibility", low: "Non-Food", high: "Food",
    info: "Whether the object looks like something you could eat. Food at one end, objects that are not food at the other.",
  },
];
