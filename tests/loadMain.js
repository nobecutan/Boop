const fs = require("node:fs");
const path = require("node:path");

const scripts = path.join(__dirname, "..", "Boop", "Boop", "scripts");

// Stand-in for Boop's own require, see Script+Require.swift.
function boopRequire(name) {
  const code = fs.readFileSync(
    path.join(scripts, "lib", name.replace("@boop/", "") + ".js"),
    "utf8"
  );
  const module = { exports: {} };
  new Function("exports", "module", "require", code).call(
    module.exports,
    module.exports,
    module,
    boopRequire
  );
  return module.exports;
}

// Load a Boop script file and return its `main(state)` function.
// The scripts only define `main`, so no global `state` stub is needed:
// evaluating the source and returning `main` is sufficient.
module.exports = function loadMain(scriptName) {
  const code = fs.readFileSync(path.join(scripts, scriptName), "utf8");
  return new Function("require", code + "\nreturn main;")(boopRequire);
};
