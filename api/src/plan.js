// GET returns the signed-in person's plan. PUT saves it, unless another device saved first (409).

const MAX_BYTES = 1_000_000;

/** Static Web Apps sets this header itself after sign-in, replacing anything a caller sends. */
function signedInUser(header) {
  try {
    const user = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    return user.userId && user.userRoles?.includes("authenticated") ? user : null;
  } catch {
    return null;
  }
}

export async function handlePlan({ method, principal, text }, { store, allowedUsers }) {
  const user = signedInUser(principal ?? "");
  if (!user) return { status: 401 };

  const allowed = (allowedUsers ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes((user.userDetails ?? "").toLowerCase())) return { status: 403 };

  if (method === "GET") return { status: 200, jsonBody: await store.read(user.userId) };

  const body = await text();
  if (Buffer.byteLength(body) > MAX_BYTES) return { status: 413 };
  let input;
  try { input = JSON.parse(body); } catch { return { status: 400 }; }
  const { etag, state } = input ?? {};
  const isPlan = state?.app === "practice-plan" && typeof state.weeks === "object" && state.weeks !== null;
  if (!isPlan || !(etag === null || typeof etag === "string")) return { status: 400 };

  const saved = await store.write(user.userId, state, etag);
  return saved ? { status: 200, jsonBody: { etag: saved } } : { status: 409, jsonBody: await store.read(user.userId) };
}
