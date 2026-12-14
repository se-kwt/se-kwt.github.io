// Adds or removes a password user for the CMS. It prints the new value of the
// CMS_USERS setting for you to paste into Netlify; it saves and sends nothing,
// and the value holds only a scrambled (hashed) form of each password.
//
//   node tools/cms-user.mjs
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { hashPassword } from "../netlify/lib/password.mjs";
import { normaliseUsername } from "../netlify/lib/session.mjs";

const MIN_PASSWORD_LENGTH = 12;

function readUsers(json) {
  if (!json.trim()) return {};
  try {
    const users = JSON.parse(json);
    if (users && typeof users === "object" && !Array.isArray(users)) return users;
  } catch {}
  throw new Error("That is not a CMS_USERS value. Copy the whole value from Netlify, or leave it empty.");
}

function readName(username) {
  const name = normaliseUsername(username);
  if (!name) throw new Error("Usernames are 2 to 32 characters: letters, numbers, dot, dash or underscore.");
  return name;
}

export async function addUser(existingJson, username, password) {
  const users = readUsers(existingJson);
  const name = readName(username);
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`);
  }
  users[name] = await hashPassword(password);
  return JSON.stringify(users);
}

export function removeUser(existingJson, username) {
  const users = readUsers(existingJson);
  const name = readName(username);
  if (!Object.hasOwn(users, name)) throw new Error(`There is no user called ${name}.`);
  delete users[name];
  return JSON.stringify(users);
}

async function main() {
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  const askSecret = async (question) => {
    process.stdout.write(question);
    hidden = true;
    const answer = await terminal.question("");
    hidden = false;
    process.stdout.write("\n");
    return answer;
  };

  try {
    const current = await terminal.question(
      "Paste the current CMS_USERS value from Netlify (empty the first time), then press Enter:\n",
    );
    const username = await terminal.question("Username: ");
    const password = await askSecret("Password (leave empty to remove this user): ");
    let value;
    if (password) {
      if ((await askSecret("Same password again: ")) !== password) throw new Error("The two passwords differ.");
      value = await addUser(current, username, password);
    } else {
      value = removeUser(current, username);
    }
    console.log(`\nSet CMS_USERS in Netlify to this whole line:\n\n${value}\n`);
    if (!current.trim()) {
      console.log(`First time only, set CMS_SESSION_SECRET to:\n\n${randomBytes(32).toString("base64url")}\n`);
    }
  } catch (error) {
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  } finally {
    terminal.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
