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

// the five rating scales of session 2, in this order on screen; each 1..5
window.SCALES = [
  { name: "glossiness", title: "Glossiness", low: "Matte", high: "Glossy" },
  { name: "translucency", title: "Translucency", low: "Opaque", high: "Translucent" },
  { name: "smoothness", title: "Smoothness", low: "Rough", high: "Smooth" },
  { name: "hardness", title: "Hardness", low: "Soft", high: "Hard" },
  { name: "edibility", title: "Edibility", low: "Non-Food", high: "Food" },
];
