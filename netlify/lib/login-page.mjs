// The popup that offers both sign-ins, in the website's design: the navy form card
// of the admission enquiry over the faint grid. wordmark.png is served from
// netlify/public/; the ring and wedge are the site's shapes.
export function loginPage({ error = "", status = 200 } = {}) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign in | AIIS Content Manager</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500&family=Montserrat:wght@700;800&display=swap">
<style>
  * { box-sizing: border-box; }
  body {
    --line: color-mix(in srgb, #2c2b7a 4%, transparent);
    margin: 0; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 1rem; overflow-x: hidden; color: #2a3242; font: 400 15px/1.4 "Inter", Arial, sans-serif;
    background-color: #f8f9fc;
    background-image: linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px);
    background-size: 28px 28px; background-position: 50% 0;
  }
  .logo { display: block; width: auto; height: 38px; margin-bottom: 1rem; }
  main { width: min(24rem, 100%); padding: 1.5rem 2rem; background: #2c2b7a; color: #fff; border-radius: 20px; }
  h1 { margin: 0 0 1rem; font: 400 2rem/1.1 "Anton", Impact, "Arial Narrow", sans-serif; text-transform: uppercase; }
  label { display: block; margin-bottom: 0.75rem; font: 700 0.75rem/1.4 "Montserrat", Arial, sans-serif; }
  input { display: block; width: 100%; height: 2.75rem; margin-top: 0.35rem; padding: 0 0.875rem; border: 0; border-radius: 10px; background: #fff; color: #2a3242; font: 500 15px "Inter", Arial, sans-serif; }
  button, a.button { display: flex; align-items: center; justify-content: center; width: 100%; height: 3rem; border-radius: 999px; font: 800 0.9375rem "Montserrat", Arial, sans-serif; cursor: pointer; }
  button { margin-top: 1.25rem; border: 2px solid #ff6600; background: #ff6600; color: #1a1947; }
  button:hover { background: #ff9751; border-color: #ff9751; }
  a.button { border: 2px solid rgb(255 255 255 / 0.4); color: #fff; text-decoration: none; }
  a.button:hover { border-color: #fff; }
  :focus-visible { outline: 3px solid #5cb9eb; outline-offset: 2px; }
  .or { display: flex; align-items: center; gap: 0.75rem; margin: 0.75rem 0; color: #c6c7e8; font-size: 0.8125rem; }
  .or::before, .or::after { content: ""; flex: 1; border-top: 1px solid rgb(255 255 255 / 0.2); }
  .error { margin: 0 0 0.75rem; padding: 0.5rem 0.75rem; border-radius: 10px; background: #fff; color: #a4161a; font-weight: 500; }
  svg { position: fixed; display: none; }
  .ring { left: 8vw; bottom: 18vh; width: 48px; }
  .wedge { right: 0; top: 0; width: 96px; }
  @media (min-width: 640px) { svg { display: block; } }
</style>
</head>
<body>
<svg class="wedge" viewBox="0 0 96 96" aria-hidden="true"><path d="M0 0h96a96 96 0 0 1-96 96z" fill="#FF6600"/></svg>
<svg class="ring" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="40" fill="none" stroke="#5CB9EB" stroke-width="12"/></svg>
<img class="logo" src="/wordmark.png" alt="Aspire Indian International School">
<main>
  <h1>Sign in</h1>
  ${error ? `<p class="error" role="alert">${error}</p>` : ""}
  <form method="post" action="/auth/password">
    <label>Username <input name="username" autocomplete="username" autocapitalize="none" required autofocus></label>
    <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
    <button type="submit">Sign in</button>
  </form>
  <p class="or">or</p>
  <a class="button" href="/auth/github">Sign in with GitHub</a>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    },
  });
}
