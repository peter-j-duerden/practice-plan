// Goes straight to the app, unless this browser has progress from before the move that hasn't been backed up.
const saved = localStorage.getItem("practice-plan");
if (!saved || localStorage.getItem("practice-plan-backed-up")) {
  location.replace(document.getElementById("open").href);
} else {
  document.getElementById("old").hidden = false;
}
document.getElementById("backup").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([saved], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: "practice-plan-backup.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  localStorage.setItem("practice-plan-backed-up", "yes");
});
