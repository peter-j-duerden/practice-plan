const saved = localStorage.getItem("practice-plan");
document.getElementById("old").hidden = !saved;
document.getElementById("backup").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([saved], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: "practice-plan-backup.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
