// Username/password sign-in: checks the password against CMS_USERS and hands the
// CMS a signed session through the same popup handshake as GitHub sign-in.
import { loginPage } from "./login-page.mjs";
import { allowedOrigins, resultPage } from "./oauth.mjs";
import { verifyPassword } from "./password.mjs";
import { createSession, normaliseUsername, parseUsers, passwordLoginEnabled } from "./session.mjs";

// Checked for unknown usernames, so they take as long to refuse as real ones.
const NOBODY = `scrypt$32768$8$1$${"A".repeat(22)}$${"A".repeat(43)}`;
const MAX_PASSWORD_LENGTH = 1024;

function text(status, body) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function handlePassword(request, env) {
  if (request.method !== "POST") return text(405, "Method not allowed.");
  if (!passwordLoginEnabled(env)) return text(404, "Password sign-in is not set up.");
  const origins = allowedOrigins(env);
  if (origins.length === 0) return text(500, "Login is not configured: ALLOWED_ORIGINS is missing.");

  let form;
  try {
    form = await request.formData();
  } catch {
    return text(400, "Bad sign-in request.");
  }
  const username = normaliseUsername(form.get("username"));
  const password = String(form.get("password") ?? "").slice(0, MAX_PASSWORD_LENGTH);
  const stored = parseUsers(env.CMS_USERS).get(username);
  const matches = await verifyPassword(password, stored ?? NOBODY);
  if (!stored || !matches) return loginPage({ error: "Wrong username or password.", status: 401 });

  const token = await createSession(username, stored, env.CMS_SESSION_SECRET);
  return resultPage(origins, "success", { token, provider: "github" });
}
