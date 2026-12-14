import { test } from "node:test";
import assert from "node:assert/strict";
import { addUser, removeUser } from "./cms-user.mjs";
import { verifyPassword } from "../netlify/lib/password.mjs";

test("adds the first user, then a second, keeping the first", async () => {
  const one = await addUser("", "Mary", "correct horse battery");
  const two = JSON.parse(await addUser(one, "john", "another long password"));
  assert.deepEqual(Object.keys(two), ["mary", "john"]);
  assert.equal(await verifyPassword("correct horse battery", two.mary), true);
});

test("the same name replaces the password", async () => {
  const one = await addUser("", "mary", "correct horse battery");
  const users = JSON.parse(await addUser(one, "mary", "a brand new password"));
  assert.equal(await verifyPassword("correct horse battery", users.mary), false);
  assert.equal(await verifyPassword("a brand new password", users.mary), true);
});

test("removes a user, and says so if there is no such user", async () => {
  const one = await addUser("", "mary", "correct horse battery");
  assert.equal(removeUser(one, "MARY"), "{}");
  assert.throws(() => removeUser(one, "john"), /no user/i);
});

test("refuses short passwords, bad names and a damaged current value", async () => {
  await assert.rejects(addUser("", "mary", "short"), /12 characters/);
  await assert.rejects(addUser("", "__proto__", "correct horse battery"), /Usernames/);
  await assert.rejects(addUser("{oops", "mary", "correct horse battery"), /CMS_USERS/);
  await assert.rejects(addUser("[1]", "mary", "correct horse battery"), /CMS_USERS/);
});
