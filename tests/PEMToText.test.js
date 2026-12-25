const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const assert = require("node:assert");
const loadMain = require("./loadMain");

const main = loadMain("PEMToText.js");
const fixtures = path.join(__dirname, "fixtures", "pem-to-text");
const read = (file) => fs.readFileSync(path.join(fixtures, file), "utf8");

function run(text) {
  const state = { text, postError: (message) => (state.error = message) };
  main(state);
  return state;
}

// Every <name>.pem is compared with <name>.txt
for (const file of fs.readdirSync(fixtures).filter((f) => f.endsWith(".pem"))) {
  test(`PEM to Text: ${file}`, () => {
    const state = run(read(file));
    assert.strictEqual(state.text, read(file.replace(".pem", ".txt")));
    assert.strictEqual(state.error, undefined);
  });
}

const csr = read("csr.pem");
const csrText = read("csr.txt");

test("PEM to Text: replaces every block and keeps the text around it", () => {
  const key = "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----";
  const state = run(`first\n${csr}between\n${csr}${key}\n`);
  assert.strictEqual(
    state.text,
    `first\n${csrText.trimEnd()}\n\n\nbetween\n${csrText}${key}\n`
  );
});

test("PEM to Text: two empty lines between the certificates of a chain", () => {
  const root = read("root.txt");
  assert.strictEqual(
    run(read("qualified.pem") + read("root.pem")).text,
    `${read("qualified.txt")}\n\n${root}`
  );
});

test("PEM to Text: a broken block stays as it is and is reported", () => {
  const broken = csr.replace("MIHsMIGUAgEA", "MIHsMIGU");
  const state = run(csr + broken);
  assert.ok(state.text.startsWith(csrText.trimEnd()));
  assert.ok(state.text.endsWith(broken));
  assert.match(state.error, /^1 of 2 not decoded: /);
});

test("PEM to Text: input without a certificate or CSR is left alone", () => {
  const state = run("hello");
  assert.strictEqual(state.text, "hello");
  assert.match(state.error, /No PEM/);
});

test("PEM to Text: a line break in a name cannot fake a line", () => {
  const der = Buffer.from(csr.replace(/-----.*-----/g, ""), "base64");
  der[der.indexOf("Musterfrau") + 6] = 0x0a;
  const { text } = run(
    `-----BEGIN CERTIFICATE REQUEST-----\n${der.toString("base64")}\n-----END CERTIFICATE REQUEST-----`
  );
  assert.ok(text.includes("surname: Muster\\u000arau"));
});
