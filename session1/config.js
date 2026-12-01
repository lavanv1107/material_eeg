// settings for the online version (GitHub Pages). The desktop app ignores this.
window.CONFIG = {
  // where the data goes: the web app URL of drive/upload.gs (saves into your Google
  // Drive folder, one folder per subject), or else a DataPipe experiment ID. With
  // neither, or with ?test=1 in the link, it runs in test mode: nothing is sent, the
  // rows are printed to the browser console (F12) instead.
  driveURL: "https://script.google.com/macros/s/AKfycbxCr2mN2rvJfvgrKSv16ZazdOUZR7zHMizolq_H-ldPvLaZ5FV8CrL-6ycF4YMXUKqT/exec",
  experimentID: "",
  taskMinutes: 30, // no new round starts after this, per part
  practiceItems: 4, // items in the one practice round before each part
};
