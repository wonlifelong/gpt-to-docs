const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const worker = fs.readFileSync(path.join(__dirname, "chrome", "worker.js"), "utf8");
const message = {type: "GPT_TO_DOCS_EXPORT", html: "<p>Hello</p>", name: "Title"};
const sender = {id: "extension", origin: "https://chatgpt.com", tab: {}};

function setup(tokens, replies) {
  const calls = [];
  const removed = [];
  let listener;
  const context = {
    TextEncoder, crypto, AbortSignal,
    fetch: async (url, options) => { calls.push({url, options}); return replies.shift(); },
    chrome: {
      runtime: {
        id: "extension", getManifest: () => ({oauth2: {client_id: "configured"}}),
        onMessage: {addListener: callback => { listener = callback; }}
      },
      identity: {
        getAuthToken: async () => tokens.shift(),
        removeCachedAuthToken: async ({token}) => removed.push(token)
      }
    }
  };
  vm.runInNewContext(worker, context);
  return {calls, removed, listener, send: (msg = message, from = sender) =>
    new Promise(resolve => listener(msg, from, resolve))};
}

const ok = id => ({ok: true, status: 200, json: async () => ({id})});
test("uploads multipart HTML and accepts modern and legacy token formats", async () => {
  for (const token of [{token: "fake"}, "fake"]) {
    const app = setup([token], [ok("doc_1")]);
    const result = await app.send();
    assert.equal(result.url, "https://docs.google.com/document/d/doc_1/edit");
    assert.equal(app.calls[0].options.headers.Authorization, "Bearer fake");
    assert.match(app.calls[0].options.body, /<p>Hello<\/p>/);
    assert.equal(app.calls[0].options.redirect, "error");
  }
});
test("401 clears cached token and retries once", async () => {
  const app = setup([{token: "old"}, {token: "new"}], [{status: 401}, ok("doc")]);
  assert.equal((await app.send()).url, "https://docs.google.com/document/d/doc/edit");
  assert.deepEqual(app.removed, ["old"]);
  assert.equal(app.calls.length, 2);
});
test("rejects other origins, malformed messages and invalid document IDs", async () => {
  const app = setup(["fake"], [ok("../invalid")]);
  assert.equal(app.listener(message, {...sender, origin: "https://example.com"}, () => {}), undefined);
  assert.equal(app.listener(message, {...sender, id: "other"}, () => {}), undefined);
  assert.match((await app.send({...message, html: 123})).error, /Invalid/);
  assert.equal(app.calls.length, 0);
  assert.match((await app.send()).error, /valid document ID/);
});
test("missing token fails before upload", async () => {
  const app = setup([{}], []);
  assert.match((await app.send()).error, /access token/);
  assert.equal(app.calls.length, 0);
});
