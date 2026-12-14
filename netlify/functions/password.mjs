import { handlePassword } from "../lib/password-login.mjs";

export default (request) => handlePassword(request, process.env);

// Slows password guessing: 10 tries a minute from one address.
export const config = {
  path: "/auth/password",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
