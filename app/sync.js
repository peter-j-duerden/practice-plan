// Keeps this browser's plan and the one in the account the same. Without a sign-in it does nothing.
import { cleanState, canonical, emptyState, mergeStates } from "./plan.js";

const BASE = "practice-plan-synced"; // what this browser and the account last agreed on
const SIGN_IN = { link: "Sign in", href: "/.auth/login/aad?post_login_redirect_uri=/" };
const SIGN_OUT = { link: "Sign out", href: "/.auth/logout?post_logout_redirect_uri=/" };

function readBase(user) {
  try {
    const saved = JSON.parse(localStorage.getItem(BASE));
    if (saved.user === user) return { etag: saved.etag, state: cleanState(saved.state) };
  } catch { /* first sync on this browser */ }
  return { etag: null, state: emptyState() };
}

export function startSync({ get, set, show }) {
  let user = null;
  let running = false;
  let again = false;
  let timer;

  const writeBase = (etag, state) => localStorage.setItem(BASE, JSON.stringify({ user, etag, state }));

  function signedOut() {
    user = null;
    show({ text: "Not signed in, so this plan is only on this device.", ...SIGN_IN });
  }

  async function call(options = {}) {
    const response = await fetch("/api/plan", { cache: "no-store", redirect: "error", ...options });
    if (response.status === 401) { signedOut(); return null; }
    if (response.status === 403) {
      user = null;
      show({ text: "That account can't use this plan.", ...SIGN_OUT });
      return null;
    }
    if (!response.ok && response.status !== 409) throw new Error(`Sync failed: ${response.status}`);
    const { etag, state } = await response.json();
    return { ok: response.ok, etag, state: state ? cleanState(state) : undefined };
  }

  function takeIn(remote) {
    const theirs = remote.state ?? emptyState();
    const mine = get();
    const merged = mergeStates(readBase(user).state, mine, theirs);
    writeBase(remote.etag, theirs);
    if (canonical(merged) !== canonical(mine)) set(merged);
  }

  async function run(pull) {
    if (!user) return;
    if (running) { again = true; return; }
    running = true;
    clearTimeout(timer);
    try {
      if (pull) {
        const remote = await call();
        if (!remote) return;
        takeIn(remote);
      }
      for (let tries = 0; tries < 5; tries++) {
        const base = readBase(user);
        const sending = structuredClone(get());
        if (canonical(sending) === canonical(base.state)) break;
        const body = JSON.stringify({ etag: base.etag, state: sending });
        // keepalive lets a save finish when the page is closing; browsers cap it at 64 KB.
        const reply = await call({ method: "PUT", body, keepalive: body.length < 60000, headers: { "Content-Type": "application/json" } });
        if (!reply) return;
        if (reply.ok) writeBase(reply.etag, sending);
        else takeIn(reply); // another device saved first: combine, then try again
      }
      show({ text: "Saved to your account.", ...SIGN_OUT });
    } catch {
      show({ text: "Can't reach your account just now. Changes are safe on this device and will be sent later." });
      timer = setTimeout(() => run(true), 30000);
    } finally {
      running = false;
      if (again) { again = false; run(false); }
    }
  }

  async function begin() {
    let principal;
    try {
      const response = await fetch("/.auth/me", { cache: "no-store" });
      if (response.status === 404) return; // hosted somewhere without accounts
      principal = (await response.json()).clientPrincipal;
    } catch {
      show({ text: "Offline. Changes are safe on this device and will be sent later." });
      return;
    }
    if (!principal) { signedOut(); return; }
    user = principal.userId;
    await run(true);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) run(false);
    else if (user) run(true);
    else begin();
  });
  window.addEventListener("online", () => (user ? run(true) : begin()));
  begin();

  return {
    changed() {
      if (!user) return;
      show({ text: "Saving…" });
      clearTimeout(timer);
      timer = setTimeout(() => run(false), 1000);
    },
  };
}
