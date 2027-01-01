# Hazel Lane Bakery: rules for the AI

Read this file before you change anything.

## The project
- `src/` is the Angular 22 app, `server/` is a small Node server with SQLite.
- `shared/` holds the prices and the order rules. The page and the server both use it.

## Angular
- Standalone components, signals, `@if` and `@for`. No NgModules.
- Three layers: component, store, service.
  - The component shows data and passes on clicks. It stays thin.
  - The store holds the signals and the logic.
  - The service talks to the server, and nobody else does.
- Separate files for TypeScript, HTML and CSS.

## Data
- Money is whole cents. Never euros with a comma.
- The server checks everything again. It never trusts the page.

## Never
- Do not install packages.
- Do not invent facts. Write [MISSING: what you need].
- Do not change files that the task does not need.

## Before you say "finished"
- Run `npm run build` and repair every error.
- I look at the page in the browser myself. Do not write scripts for that.
- Say what you checked, and what you did not check.
