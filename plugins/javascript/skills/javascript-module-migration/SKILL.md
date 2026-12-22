---
name: javascript-module-migration
description: Moves a Node or browser project from CommonJS to ES modules, or fixes a broken mix of both, without breaking consumers. Use for ERR_REQUIRE_ESM, "Cannot use import statement outside a module", "require is not defined in ES module scope", "__dirname is not defined", "does not provide an export named", ERR_MODULE_NOT_FOUND after adding type module, or when a dependency went ESM-only.
license: MIT
---

# CommonJS to ES modules

Many projects do not need a full move. If one dependency became ESM-only, a newer Node version may be the whole fix. Decide that before touching a hundred files.

## 1. Decide if you need it

Run `node -v` on the developer machine, in CI and on the server. The lowest one counts.

| Node | `require()` of an ES module |
| --- | --- |
| 20.19 and later in 20.x, 22.12 and later | Works without a flag |
| 24.15 and later | Works and is no longer marked experimental |
| Older | Fails with `ERR_REQUIRE_ESM`. Use `await import()` or upgrade |

`require()` still fails with `ERR_REQUIRE_ASYNC_MODULE` if the module, or anything it imports, uses top-level `await`. The result is a namespace object, so a default export is at `.default`.

| Goal | Do |
| --- | --- |
| Use one ESM-only package in an app | Upgrade Node and keep `require`, or use dynamic `import()` |
| New app code, bundler already used | Write `import`, let the bundler handle it |
| Move a whole app | Steps 2 to 5 |
| Publish a library | Step 6 |

## 2. Prepare without changing the module type

1. Get tests or at least a start-up smoke test. Module errors appear at load time, so starting every entry point finds most of them.
2. List entry points: scripts in package.json, cron jobs, workers, serverless handlers, and config files that tools load.
3. Rename files that must stay CommonJS to `.cjs`. Old tool configs are the usual ones.
4. Find what will break:

```bash
grep -rnE "__dirname|__filename|require\.(resolve|main|cache)|module\.parent|exports\.|require\([^'\"]" --include=*.js src scripts
```

## 3. Convert

Either go file by file with `.mjs`, leaves first, or set `"type": "module"` once and convert everything in one commit. For an app under a few hundred files, one commit with a codemod is usually easier. Do not mix it with other changes.

| CommonJS | ES module |
| --- | --- |
| `const x = require('./x')` | `import x from './x.js'` with the full file name |
| `require('./lib')` for a folder | `import lib from './lib/index.js'` |
| `module.exports = { a, b }` | `export { a, b }`, so names can be imported |
| `__dirname`, `__filename` | `import.meta.dirname`, `import.meta.filename` |
| `require.main === module` | `import.meta.main` where supported, else compare with `process.argv[1]` |
| `require('./data.json')` | `import data from './data.json' with { type: 'json' }` |
| `require(name)` at run time | `await import(name)`, or `createRequire(import.meta.url)` |
| `if (x) require('y')` | `if (x) await import('y')` |

`import.meta.dirname` needs Node 20.11 or later. For older versions use `dirname(fileURLToPath(import.meta.url))`.

## 4. Behavior that changes silently

- **Order.** All `import` lines run before the first statement of the file. Code like `process.env.X = '1'` or `require('dotenv').config()` above other requires now runs too late. Move it to its own file and import that first, or start with `node --env-file=.env`.
- **Strict mode** is always on, and top-level `this` is `undefined`.
- **Named imports from CommonJS** work only for exports Node can detect by reading the text. If you get "Named export 'x' not found", import the default and destructure it.
- **Imports are read-only live bindings.** Tests that replace a function on the module object no longer work. Pass the dependency in, or use the test runner's module mock.
- **Circular imports** that returned a half-filled object now throw "Cannot access 'x' before initialization". Move the shared part into a third file.
- **Two copies.** If one part uses `require` and another `import` for a package with separate builds, you get two instances. Broken `instanceof`, lost settings and duplicate singletons are the signs.
- **`import()` of a Windows path** needs `pathToFileURL(path).href`.

## 5. Tools

Update and check each: test runner, linter `sourceType`, bundler config, process manager, Docker `CMD`, and serverless handler settings. In TypeScript, set `module` to `nodenext` for code that Node runs directly, or `preserve` with `moduleResolution: bundler` for bundled code. With `nodenext`, relative imports need extensions.

## 6. Libraries

- If all supported Node versions can `require` ES modules, publish ESM only. It removes the dual build and its bugs. It is still a major version for consumers.
- If you must ship both, let one build wrap the other so state exists once, and order `exports` conditions with `types` first and `default` last.
- Adding an `exports` field blocks every deep path you do not list. That alone is a breaking change.
- To give `require()` users the class or function itself, add `export { Thing as 'module.exports' }`. Named exports are then hidden from them unless attached to it.
- Test the packed file, not the source folder: `npm pack`, install the tarball in an empty project, then load it with both `import` and `require`.

## 7. Prove it

Start every entry point on the lowest supported Node version. Run the tests, one production build, and one real request. Search the output for `ExperimentalWarning` and for `[object Module]`, which shows a namespace used where a value was expected.

## Report

State the chosen route and why, the minimum Node version now required, files left as `.cjs` and the reason, behavior that changed (order, mocks, deep imports), and what was started to prove it. Get approval before raising the Node version on a server or publishing a package.
