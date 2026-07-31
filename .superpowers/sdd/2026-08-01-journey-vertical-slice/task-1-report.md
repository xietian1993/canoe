# Task 1 Report: Native Project Shell and Structural Verifier

## Delivered

- Added the native WeChat mini-program configuration and a one-page onboarding shell.
- Preserved the required AppID (`wx1aae55cd7207f6fe`) and configured `miniprogram/` as the project root.
- Added `verifyProject(rootDir)`, which parses the two JSON configuration files and verifies the configured root, AppID, registered pages, and each registered page's `.js`, `.json`, `.wxml`, and `.wxss` files.
- Added a Node built-in test that invokes the real verifier against the project root.
- Added `project.private.config.json`, `node_modules/`, and `coverage/` to `.gitignore` while retaining the pre-existing ignore rules.

## TDD evidence

### RED

Command:

```sh
node --test tests/static/project-structure.test.js
```

Key output:

```text
Error: Cannot find module '../../scripts/verify-miniprogram'
✖ tests/static/project-structure.test.js
ℹ pass 0
ℹ fail 1
```

The failure was expected: no production verifier module existed when the test was introduced.

### GREEN

Command:

```sh
node --test tests/static/project-structure.test.js
```

Key output:

```text
✔ native shell declares onboarding and valid miniprogramRoot
ℹ pass 1
ℹ fail 0
```

## Full verification

Command:

```sh
npm test && npm run verify
```

Output:

```text
> test
> node --test

✔ native shell declares onboarding and valid miniprogramRoot
ℹ tests 1
ℹ pass 1
ℹ fail 0

> verify
> node scripts/verify-miniprogram.js

pages=1
RESULT=PASS
```
