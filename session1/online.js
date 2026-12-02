// online version of a session (GitHub Pages + Google Drive or DataPipe): does in the
// browser what session_1.py does in the desktop app, with the same methods, so
// index.html runs either way; which session comes from sessions.js. Each round's rows
// are sent as their own csv file (arranging rounds: same columns as the desktop csv;
// ratings: one row per object): to drive/upload.gs, which files them per subject in
// Google Drive and keeps a combined csv, or to DataPipe (merge_online.py then joins
// them). Progress is kept in the browser (localStorage), so a participant who closes
// the tab can open their link again and go on from the round they were on.

const DATAPIPE = "https://pipe.jspsych.org/api/data/";
const FOLDERS = {
  tutorial_silhouettes: "practice", // made-up pictures for the tutorial animations
  tutorial_crops: "practice_textures",
  silhouettes: "silhouettes",
  crops: "crops",
  objects: "cutouts", // session 2: the whole objects, cut out
  ratings: "photos", // session 2 ratings: the original photos
};
const COLUMNS = [
  "participant", "order", "task", "trial", "sweep", "image", "x", "y",
  "zooms", "zoom_seconds", "n_items", "seconds", "time",
];

const pad = (n, w = 2) => String(n).padStart(w, "0");

// local time with its utc offset, like python's isoformat(timespec="seconds")
function isoNow() {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`
  );
}

function stampNow() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function randomCode(n = 6) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
}

function shuffled(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function csvLine(values) {
  return values.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",");
}

// localStorage can be missing or blocked (private windows): then there is no resume
const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* no resume */ }
  },
};

class OnlineSession {
  constructor() {
    const params = new URLSearchParams(location.search);
    this.test = params.get("test") === "1" || !(window.CONFIG.driveURL || window.CONFIG.experimentID);
    this.state = null;
    this.block = null; // the block in progress: {task, names, segmentStart}
    this.current = null; // the round on screen: {sweep, items}
    this.manifest = null;
    this.design = null;
    this.sending = Promise.resolve();
  }

  get key() {
    return `${SESSION.key}-${this.state.participant}`;
  }

  file(part) {
    const s = this.state;
    return `sub-${pad(s.participant)}_session${SESSION.number}_${s.stamp}_${s.code}_${part}.csv`;
  }

  async load(path) {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) throw new Error(`could not load ${path} (${response.status})`);
    return response.json();
  }

  save() {
    store.set(this.key, this.state);
  }

  // participant from the link (?id=17); the parts and their order come from sessions.js
  async setup(participant) {
    participant = String(participant ?? "").trim();
    if (!/^\d+$/.test(participant)) return { error: "missing id" };
    if (SESSION.requires && !store.get(`${SESSION.requires}-${participant}`)?.finished) return { locked: true };
    [this.manifest, this.design] = await Promise.all([this.load("stimuli/manifest.json"), this.load("design.json")]);
    const saved = store.get(`${SESSION.key}-${participant}`);
    // marked done from the home page (&done=1, done in the lab): nothing to run or send
    if (saved?.external) return { finished: true, test: this.test };
    if (saved && saved.version === 1) {
      this.state = saved;
    } else {
      const tasks = SESSION.parts(participant);
      this.state = {
        version: 1,
        participant,
        order: tasks.join("-"),
        tasks,
        stamp: stampNow(),
        code: randomCode(), // keeps file names unique if the same id starts twice
        blocks: {},
        loads: 0,
        unsent: [],
        finished: false,
      };
    }
    this.state.loads += 1;
    this.save();
    this.sendInfo();
    this.flush();
    const progress = {};
    for (const task of Object.keys(FOLDERS)) {
      const b = this.state.blocks[task];
      progress[task] = !b ? "new" : b.done ? "done" : "started";
    }
    return {
      tasks: this.state.tasks,
      progress,
      resumed: this.state.loads > 1,
      finished: this.state.finished,
      test: this.test,
    };
  }

  schedule(task, n) {
    // ratings: every object once, alone, in a random order
    if (task === "ratings") return shuffled([...Array(n).keys()]).map((i) => [0, [i]]);
    const index = Object.fromEntries(this.manifest[FOLDERS[task]].map((name, i) => [name, i]));
    const rounds = [[0, [...Array(n).keys()]]];
    for (const sweep of shuffled(Object.keys(this.design))) {
      for (const names of shuffled(this.design[sweep])) {
        rounds.push([Number(sweep), names.map((name) => index[name])]);
      }
    }
    return rounds;
  }

  async preview_images(task) {
    return this.manifest[FOLDERS[task]].map((name) => `stimuli/${FOLDERS[task]}/${name}`);
  }

  // whether the ratings ask for the object's name: yes, unless this participant began
  // the ratings before the name box was added (their file then keeps its old columns)
  async ratings_ask_name() {
    const b = this.state.blocks.ratings;
    return !b || !!b.askName;
  }

  async start_block(task) {
    const names = this.manifest[FOLDERS[task]];
    if (!this.state.blocks[task]) {
      this.state.blocks[task] = { rounds: this.schedule(task, names.length), trial: 0, used: 0, done: false };
      if (task === "ratings") this.state.blocks[task].askName = true;
      this.save();
    }
    this.block = { task, names, segmentStart: performance.now() };
    const images = names.map((name) => `stimuli/${FOLDERS[task]}/${name}`);
    // load the pictures before the first round, so they do not pop in one by one
    await Promise.all(images.map((src) => new Promise((resolve) => {
      const img = new Image();
      img.onload = img.onerror = resolve;
      img.src = src;
    })));
    return { images };
  }

  elapsed() {
    const b = this.state.blocks[this.block.task];
    return b.used + (performance.now() - this.block.segmentStart) / 1000;
  }

  async next_trial() {
    const b = this.state.blocks[this.block.task];
    if (b.trial >= b.rounds.length) {
      if (!b.done) {
        b.done = true;
        this.save();
      }
      return null;
    }
    const [sweep, items] = b.rounds[b.trial];
    this.current = { sweep, items };
    return { trial: b.trial + 1, total: b.rounds.length, items };
  }

  async save_trial(positions, seconds, zooms, zoomSeconds) {
    const task = this.block.task;
    const b = this.state.blocks[task];
    const { sweep, items } = this.current;
    const trial = b.trial + 1;
    const time = isoNow();
    const rows = items.map((i, k) => csvLine([
      this.state.participant, this.state.order, task, trial, sweep, this.block.names[i],
      positions[k][0].toFixed(4), positions[k][1].toFixed(4), zooms[k], zoomSeconds[k].toFixed(2),
      items.length, seconds.toFixed(2), time,
    ]));
    this.queue(`${task}_trial-${pad(trial, 3)}`, COLUMNS, rows);
    return true;
  }

  // one object's ratings: values 1..5 in SCALES order; changed = how many scales were
  // moved away from the middle start at some point (0 means none was moved); name =
  // what the participant typed the object is
  async save_ratings(values, changed, seconds, name = "") {
    const b = this.state.blocks[this.block.task];
    const [i] = this.current.items;
    const trial = b.trial + 1;
    const named = !!b.askName; // ratings begun before the name box keep their old columns
    const columns = ["participant", "order", "task", "trial", "image", ...(named ? ["name"] : []), ...SCALES.map((s) => s.name), "n_changed", "seconds", "time"];
    const row = csvLine([this.state.participant, this.state.order, "ratings", trial, this.block.names[i], ...(named ? [name.replace(/\s+/g, " ")] : []), ...values, changed, seconds.toFixed(2), isoNow()]);
    this.queue(`ratings_trial-${pad(trial, 3)}`, columns, [row]);
    return true;
  }

  // the round is done: remember it and send its file in the background (the next round
  // does not wait for it)
  queue(part, columns, rows) {
    const b = this.state.blocks[this.block.task];
    b.used = this.elapsed();
    this.block.segmentStart = performance.now();
    b.trial += 1;
    this.state.unsent.push({ filename: this.file(part), data: [columns.join(","), ...rows].join("\n") + "\n" });
    this.save();
    this.flush();
  }

  sendInfo() {
    const s = this.state;
    const info = {
      participant: s.participant, order: s.order, stamp: s.stamp, code: s.code, load: s.loads,
      time: isoNow(), screen_width: screen.width, screen_height: screen.height,
      window_width: innerWidth, window_height: innerHeight, pixel_ratio: devicePixelRatio,
      user_agent: navigator.userAgent,
    };
    s.unsent.push({
      filename: this.file(`info-${pad(s.loads)}`),
      data: `${Object.keys(info).join(",")}\n${csvLine(Object.values(info))}\n`,
    });
    this.save();
  }

  // send whatever is waiting, one file at a time, oldest first; a file stays in the list
  // (and in localStorage) until DataPipe has it, so nothing is lost if the network drops
  flush() {
    this.sending = this.sending.then(async () => {
      while (this.state.unsent.length) {
        const file = this.state.unsent[0];
        if (!(await this.send(file))) return;
        this.state.unsent.shift();
        this.save();
      }
    });
    return this.sending;
  }

  async send(file) {
    if (this.test) {
      console.log(`[test mode, not sent] ${file.filename}\n${file.data}`);
      return true;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (window.CONFIG.driveURL) {
        try {
          // text/plain keeps it a "simple" request, which Apps Script accepts cross-site
          const response = await fetch(window.CONFIG.driveURL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ filename: file.filename, data: file.data }),
          });
          const body = await response.json();
          if (body.ok) return true;
          console.warn("Drive upload:", body.error);
        } catch (err) {
          console.warn("Drive upload: network error", err);
        }
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      try {
        const response = await fetch(DATAPIPE, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "*/*" },
          body: JSON.stringify({ experimentID: window.CONFIG.experimentID, filename: file.filename, data: file.data }),
        });
        if (response.status === 201 || response.status === 202) return true;
        const body = await response.json().catch(() => ({}));
        if (body.error === "FILE_EXISTS") return true; // sent before, its reply was lost
        console.warn("DataPipe:", response.status, body.error, body.message);
      } catch (err) {
        console.warn("DataPipe: network error", err);
      }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
    return false;
  }

  // end of the session: wait for the last files; returns how many could not be sent
  async finish() {
    this.state.finished = true;
    this.save();
    await this.flush();
    return { unsent: this.state.unsent.length };
  }

  quit() {}
}

window.OnlineSession = OnlineSession;
