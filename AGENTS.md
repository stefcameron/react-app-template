# AGENTS.md

Guidance for coding agents working in this repo. [README.md](README.md) documents how to use the template.

## Project overview

A starter template for React 19 apps, with everything configured in plain sight: Webpack, Babel, TypeScript (optional), Jest, ESLint, and Prettier. The app in `src/` is a small example. The tooling around it is the real product, and people copy the whole repo to start their own app. Except for [Maintaining the template](#maintaining-the-template), everything here also applies to an app made from it.

| Path | What it is |
| --- | --- |
| [`src/index.js`](src/index.js), [`src/index.html`](src/index.html) | Entry point and HTML template |
| [`src/components/`](src/components) | Example components, in both TypeScript and JavaScript |
| [`tools/tests/`](tools/tests) | Shared test setup and the `testingUtility` module |
| [`tools/eject.mjs`](tools/eject.mjs) | Copies the template into a new app |
| `static/` | Files the dev server serves at `/static/` |
| `dist/`, `coverage/` | Generated and git-ignored; never edit or commit |

## Preparing a change

1. Keep the change focused, and add or update tests for any change in behavior.
2. Run `npm test`. It must pass.
3. For a UI, build, or dependency change, also [check the app in a browser](#checking-the-app-in-a-browser).

> 🔺 ALWAYS keep everything that describes or depends on your change in sync with it. No check catches a stale doc, and most of the config mismatches below only surface once something uses them.

- **Scripts, tooling, features, or Node versions:** the [README](README.md) and this file. Supported Node versions are set by `engines` in [`package.json`](package.json).
- **A build-time global** like `WP_BUILD_ENV`: `DefinePlugin` in [`webpack.config.mjs`](webpack.config.mjs), [`src/globals.d.ts`](src/globals.d.ts), `globals` in [`jest.config.mjs`](jest.config.mjs), and `bundlerGlobals` in [`eslint.config.mjs`](eslint.config.mjs).
- **An import alias** like `testingUtility`: `paths` in [`tsconfig.json`](tsconfig.json), which ESLint also reads, and `moduleNameMapper` in `jest.config.mjs`. If built code uses it, add `resolve.alias` in `webpack.config.mjs`.
- **A new file type:** the loader rules in `webpack.config.mjs` and `transform` or `moduleNameMapper` in `jest.config.mjs`. The two are independent, so passing tests don't prove that the build works.

## Commands

Use npm; `package-lock.json` is the lockfile.

```bash
npm ci                     # install
npm start                  # dev server at http://localhost:3000; opens a browser
PORT=4000 npm start -- --no-open  # another port, without opening a browser
npm run build              # production bundle in dist/ (build:dev for development)
npm run fmt                # Prettier, write (fmt:check to verify)
npm run lint               # ESLint, tsc, and Prettier check
npm run test:unit          # Jest (test:coverage adds coverage and its thresholds)
npm run test:unit -- src/components/HelloWorld/__tests__/HelloWorld.spec.tsx
npm run test:unit -- -t 'can say hello'  # only the tests whose name matches
npm test                   # build, lint, and coverage
npm run verify             # fmt (writes files), ESLint, and tsc
```

[CI](.github/workflows/ci.yml) runs the same checks as `npm test`, through the `ci:*` scripts, on the latest stable Node; don't pin a version there.

## Architecture

**JavaScript and TypeScript are compiled separately, in both Webpack and Jest.**

|  | `.js` | `.ts`, `.tsx` |
| --- | --- | --- |
| Webpack | `babel-loader`, for the browsers in [`babel.config.js`](babel.config.js) | `ts-loader`, type-checked |
| Jest | `babel-jest` | `ts-jest`, not type-checked |

- TypeScript doesn't go through Babel. It targets `ESNext`, so newer syntax in it reaches the browser as is.
- A type error fails `npm run build` and `npm run lint:types`, but not the tests.
- JavaScript isn't type-checked at all. `WithoutPropTypes` shows the alternative: checking props at runtime with [rtvjs](https://github.com/stefcameron/rtvjs), in development only.
- `babel.config.js` must stay CommonJS; the comment at the top explains why.

**Development versus production.** `webpack.config.mjs` builds for production unless `NODE_ENV` is `development`, and sets `WP_BUILD_ENV` to match. Use that global for development-only code.

**Styles** are plain CSS files, imported by the component that uses them and injected into the page at runtime. Class names are global, not scoped.

## Testing

- Tests must be in a `__tests__` directory under `src/` and named `*.spec.*` or `*.test.*`; Jest ignores any others.
- Import from `testingUtility`, not `@testing-library/react`. It re-exports everything, but its `render()` wraps the UI in the app's providers. Add new providers to `AppProviders` in [`testRenderers.tsx`](tools/tests/testRenderers.tsx).
- Give each component an accessibility test with `a11yTest()`, as the existing specs do.
- In Jest, `WP_BUILD_ENV` is always `development` and CSS isn't loaded. Production-only code and styling need a browser check.
- Global coverage must stay at 80% or higher. Files without tests count too.

### Checking the app in a browser

No automated test opens the app or runs the bundle.

1. Use whatever browser automation MCP you have. If you have none, ask the user to install one so that the app can be checked.
2. Run `PORT=4000 npm start -- --no-open`, choosing a free port, and open http://localhost:4000.
3. Check that the page renders, that what you changed works, and that the console has no new errors. A 404 for `favicon.ico` is expected.
4. Stop the server. For a build or dependency change, repeat with the production bundle: run `npm run build`, then serve `dist/` with any static file server, such as `python3 -m http.server 4000 --directory dist`. The dev server isn't a substitute, because it also serves `static/`.
5. Stop the server.

If the app still can't be tested, say so in bold in the PR description: `**🔺 The app could not be tested in a browser.**` The only exception is if the user tells you that they tested it themselves. Never claim that it was tested otherwise.

## Code conventions

- Use named exports, and one directory per component holding its source, CSS, and `__tests__`.
- ESLint rejects comments that start with `DEBUG`, `FIXME`, or `HACK`, and `console` calls in `src/`.
- Prettier's scripts skip Markdown and HTML. Don't reformat `README.md` wholesale.

## Gotchas

- **The production bundle currently crashes on load** with `jsxDEV is not a function`, and no check catches it. Unless `NODE_ENV` is set, Babel compiles JSX for development while Webpack bundles production React. `NODE_ENV=production npm run build` works.
- **`npm start` empties `dist/`** and serves from memory. Build again if you need the files.
- **`static/` isn't part of the build.** Only the dev server serves it. Import assets from source to have them bundled.
- **`.jsx` files don't build.** ESLint and Jest accept them, but Webpack has no rule for them. Use `.js` or `.tsx`.
- **ESM-only packages** can fail in Jest until you add them to `transformIgnorePatterns` in `jest.config.mjs`, next to `rtvjs`.

## Maintaining the template

This section is only about the template repo itself.

- Keep the example app minimal. Everything added here ends up in every new app.
- `npm run eject` copies the repo to a new directory, then runs `git init` and `npm install` there. It changes nothing in the template and rewrites nothing in the copy, not even `package.json`.

> 🔺 Don't run `npm run eject` in this repo unless the user asks for a new app or you're testing the script. Always pass an absolute path outside the repo that doesn't exist yet: `npm run eject -- /path/to/my-app`. A relative path resolves against `tools/`, so `../my-app` fails and leaves a partial copy inside this repo.

- Eject skips only `.git`, `coverage`, `dist`, and `node_modules`. It doesn't read `.gitignore`, so other ignored or untracked files, such as a local `.env`, are copied too. Add new generated directories to `ignorePaths` in `tools/eject.mjs`.

After ejecting, in the new app:

1. Update `package.json`, `README.md`, and `LICENSE` for the app.
2. Keep `AGENTS.md`, but rewrite its [Project overview](#project-overview) and delete this section.
3. Delete `tools/eject.mjs`, the `eject` script, and what the docs say about them.
