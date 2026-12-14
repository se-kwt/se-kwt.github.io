// An edge function, not a serverless one: photo uploads can exceed the
// serverless request size limit.
import { handleGithub } from "../lib/github-proxy.mjs";

const NAMES = ["ALLOWED_ORIGINS", "CMS_USERS", "CMS_SESSION_SECRET", "CMS_GITHUB_TOKEN"];

export default (request) =>
  handleGithub(request, Object.fromEntries(NAMES.map((name) => [name, Netlify.env.get(name) || ""])));

export const config = { path: "/github/*" };
