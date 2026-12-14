// The CMS's route to the GitHub API (`api_root` in src/admin/config.yml).
//
// A GitHub user's own token passes straight through. A password session is
// checked here and swapped for the shared key, which never reaches the browser.
// Web APIs only: this runs as an edge function.
import { allowedOrigins } from "./oauth.mjs";
import { isSessionToken, parseUsers, passwordLoginEnabled, readSession } from "./session.mjs";

const GITHUB_API = "https://api.github.com";
const REPO = "/repos/se-kwt/se-kwt.github.io";
const BRANCH = "main";
// Password users may publish these files and nothing else: the content, and
// pictures, videos and PDFs in the upload folders of src/admin/config.yml.
// Anything wider would let them change code, and code could read the shared key.
// No SVG: opened by its address it runs script on the website, where CMS sign-ins are stored.
const PUBLISHABLE = [
  /^content\/.+\.(json|md)$/,
  /^src\/assets\/(photos|video|docs)\/.+\.(jpe?g|png|gif|webp|avif|mp4|webm|mov|pdf)$/i,
];
const COMPARE_FILE_LIMIT = 300; // GitHub lists no more than this

const EXPOSED = "link, etag, retry-after, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset";

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, cache-control, if-none-match",
    "access-control-expose-headers": EXPOSED,
    "access-control-max-age": "86400",
  };
}

function reply(status, data) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

const refuse = (message = "Your account cannot do that.") => reply(403, { message });

function allowedPath(path) {
  let decoded;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (decoded.split(/[/:]/).some((part) => part === "." || part === "..")) return false;
  return path === "/user" || path === REPO || path.startsWith(`${REPO}/`);
}

export async function handleGithub(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin && !allowedOrigins(env).includes(origin)) return refuse("This site may not use the CMS login.");

  let response;
  if (request.method === "OPTIONS") {
    response = new Response(null, { status: 204 });
  } else {
    try {
      response = await route(request, url, env, fetchImpl);
    } catch {
      response = reply(502, { message: "Could not reach GitHub. Please try again." });
    }
  }
  if (origin) {
    for (const [name, value] of Object.entries(corsHeaders(origin))) response.headers.set(name, value);
    response.headers.append("vary", "Origin");
  }
  return response;
}

async function route(request, url, env, fetchImpl) {
  const path = url.pathname.replace(/^\/github/, "");
  if (!allowedPath(path)) return refuse();

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^(token|bearer)\s+/i, "");
  if (!token) return reply(401, { message: "Please sign in." });

  // `send` calls GitHub as `credentials` and tidies the response for the CMS.
  const send = async (credentials, target, method, body) => {
    const headers = new Headers({ "user-agent": "aiis-cms", authorization: credentials });
    for (const name of ["accept", "content-type"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const upstream = await fetchImpl(GITHUB_API + target, { method, headers, body });
    const out = new Headers(upstream.headers);
    // fetch has already decompressed the body; CORS and cookies are ours to set.
    for (const name of [...out.keys()]) {
      if (/^(content-encoding|content-length|transfer-encoding|set-cookie|access-control-)/.test(name)) {
        out.delete(name);
      }
    }
    const link = out.get("link");
    if (link) out.set("link", link.replaceAll(GITHUB_API, `${url.origin}/github`));
    return new Response(upstream.body, { status: upstream.status, headers: out });
  };

  const { method } = request;
  let body;
  if (method !== "GET" && method !== "HEAD") {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 0) body = new Uint8Array(bytes);
  }

  if (!isSessionToken(token)) return send(authorization, path + url.search, method, body);

  const session = passwordLoginEnabled(env)
    ? await readSession(token, parseUsers(env.CMS_USERS), env.CMS_SESSION_SECRET)
    : null;
  if (!session) return reply(401, { message: "Your sign-in has expired. Please sign in again." });

  const shared = `token ${env.CMS_GITHUB_TOKEN}`;
  const forward = (payload = body) => send(shared, path + url.search, method, payload);
  const json = () => {
    try {
      return JSON.parse(new TextDecoder().decode(body));
    } catch {
      return null;
    }
  };
  const encode = (data) => new TextEncoder().encode(JSON.stringify(data));

  if (path === "/user") {
    return method === "GET"
      ? reply(200, { login: session.username, name: session.username, avatar_url: "" })
      : refuse();
  }
  const rest = path.slice(REPO.length);

  if (method === "GET") {
    return /^($|\/(branches|git|commits|contents|compare)(\/|$))/.test(rest) ? forward() : refuse();
  }
  if (method === "POST" && rest === "/git/blobs") return forward();

  if (method === "POST" && rest === "/git/trees") {
    const data = json();
    const ordinary = (entry) => entry?.mode === "100644" && entry.type === "blob";
    if (!Array.isArray(data?.tree) || !data.tree.every(ordinary)) return refuse();
    return forward(encode(data));
  }

  if (method === "POST" && rest === "/git/commits") {
    const data = json();
    if (!data) return refuse();
    // Record who made the change, not just the shared account.
    data.author = { name: session.username, email: `${session.username}@cms.invalid` };
    delete data.committer;
    return forward(encode(data));
  }

  // The one call that changes what is published, so the files are checked here.
  if (method === "PATCH" && rest === `/git/refs/heads/${BRANCH}`) {
    const data = json();
    if (!data || data.force || !/^[0-9a-f]+$/i.test(data.sha)) return refuse();
    const comparison = await send(shared, `${REPO}/compare/${BRANCH}...${data.sha}`, "GET");
    const result = comparison.ok ? await comparison.json() : null;
    if (result?.status === "behind" || result?.status === "diverged") {
      return refuse("The site changed while you were editing. Reload the page and try again.");
    }
    const writable = (name) => PUBLISHABLE.some((pattern) => pattern.test(name));
    const allowed =
      result?.status === "ahead" &&
      Array.isArray(result.files) &&
      result.files.length < COMPARE_FILE_LIMIT &&
      result.files.every(
        (file) => writable(file.filename) && (!file.previous_filename || writable(file.previous_filename)),
      );
    if (!allowed) return refuse("Your account can only publish page content, photos (not SVG), videos and PDFs.");
    return forward(encode({ sha: data.sha, force: false }));
  }

  return refuse();
}
