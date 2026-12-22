---
name: typescript-migration
description: Adds TypeScript to a working JavaScript project one file at a time, with a compiler setup that matches the build, a check in CI and a count of escapes that only goes down. Use when converting JS to TS, when tsc reports thousands of errors at once, when "Cannot find name 'process'" or "Option 'baseUrl' has been removed" appears after an upgrade, or when tools break on TypeScript 7. For designing the types themselves use typescript-type-design.
license: MIT
---

# Adding TypeScript gradually

Big-bang conversions stall: the branch drifts, errors get silenced with `any`, and the team ends up with TypeScript syntax but few real checks. Convert in small merged steps, with strict settings for converted files from day one.

## 1. Facts to collect first

- Installed TypeScript version: `npx tsc -v`. TypeScript 7 is the native compiler, with new defaults and removed options. Read the release notes for the version you install.
- Who compiles the code today: Vite, Next.js, esbuild, Babel, or Node itself. In most projects the bundler only strips types, and `tsc` only checks. Then use `"noEmit": true`.
- Module format and resolution: bundler projects use `"moduleResolution": "bundler"`; code run by Node uses `"module": "nodenext"`.
- Tools that read TypeScript themselves: linters, test runners, framework template checkers, doc generators. Some need the old compiler API. Check each one's docs for TypeScript 7 support before upgrading.

## 2. Settings that matter in TypeScript 6 and 7

- `strict` is on by default. Keep it on.
- `types` is empty by default. Globals like `process` or `describe` are missing until you list them: `"types": ["node", "vitest/globals"]`.
- Removed, now errors: `baseUrl` (write `paths` relative to the config file), `moduleResolution` `node`/`node10`/`classic`, `target: "es5"`, `outFile`, AMD/UMD/System modules, `esModuleInterop: false`. TypeScript 6 still accepts most of them with `"ignoreDeprecations": "6.0"`, which buys time but not a fix.
- With a `tsconfig.json` present, `tsc file.ts` refuses to run. Use `tsc -p .`, or `--ignoreConfig` for a one-off.

If a needed tool supports only the old API, install the old compiler beside the new one under an alias, as the TypeScript 7 announcement describes, and check both versions in CI until the tool catches up.

## 3. A starting config

```json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "esnext",
    "moduleResolution": "bundler",
    "allowJs": true,
    "checkJs": false,
    "noEmit": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "types": ["node"],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src"]
}
```

- `allowJs` lets TypeScript files import JavaScript files during the move.
- `checkJs: false` keeps old files quiet. A single file can opt in with `// @ts-check` on line 1, which is a cheap first step before renaming.
- Copy the alias paths from the bundler config, so both agree.
- If Node runs `.ts` files directly, add `"erasableSyntaxOnly": true`: Node only removes types, so enums, namespaces and constructor parameter properties fail there.

Get `npx tsc -p .` to zero errors with this config before renaming anything, and add it to CI. From then on the count can only go down.

## 4. Converting

1. Start with leaf files: utilities and constants that import nothing local. Their types then help every caller.
2. Rename in its own commit, with no other change, so history and blame follow the file. Fix types in the next commit.
3. Type the edges first: function parameters, return values of exported functions, API responses. Let inference handle local variables.
4. Data from outside (API, storage, forms, environment) is `unknown` until checked. See typescript-runtime-validation.
5. Converted files must stay strict. Do not loosen the config to make a file pass.

Escapes, in order of preference:

| Escape | When |
|---|---|
| A real type | Almost always |
| `unknown` and a check | Value really is unknown |
| `// @ts-expect-error reason` | A known false error; it fails when the error goes away, so it cleans itself |
| `as Type` | You know more than the compiler; write why |
| `any` | Only for a third-party gap, wrapped in one typed function |
| `// @ts-ignore`, `// @ts-nocheck` | Avoid: they hide new errors too |

Count the escapes in CI and fail if the number grows:

```bash
grep -rEo '@ts-(expect-error|ignore|nocheck)|as any|: any\b' src --include='*.ts' --include='*.tsx' | wc -l
```

## 5. Traps

- Import paths: under `nodenext`, write `./util.js` even though the file is `util.ts`. Do not mass-rename imports to `.ts` unless `allowImportingTsExtensions` or `rewriteRelativeImportExtensions` is set.
- JSDoc types change meaning in TypeScript 7 for `checkJs` files: Closure-style `function(string)` types, `@enum` and postfix `!` are not supported. Rewrite those comments before enabling checks.
- A rename can change runtime behavior. Bundlers read some `tsconfig` options when compiling TypeScript files, such as `useDefineForClassFields`, `experimentalDecorators` and the JSX settings, so class fields and decorators may start to behave differently. Run the app, not only the compiler.
- `@types/*` versions should match the library major version. A mismatch shows as missing exports.
- Generated files and build output belong in `exclude`, or every build adds errors.

## 6. Prove it

- `npx tsc -p .` passes in CI on every pull request.
- Build output works the same: run the tests and click through the converted features.
- Bundle size is unchanged. Types add nothing at runtime; enums and some helpers do.

## 7. Report back

Give the number of files converted and left, the escape count before and after, the TypeScript version, and any tool held on the old compiler with the reason. Ask before upgrading the compiler major version on a shared branch, because every developer's editor and CI change at once.
