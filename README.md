# Hazel Lane Bakery (built in VS Code, step by step)

The code, the rules file and all ten prompts from the video "Build a Real Website with AI in VS Code: Step by Step" on the channel AI Learning Stack.

A small website for an invented bakery: a home page, an order form, a database, and a page for the owner with a password. Angular 22, a small Node server, and the SQLite database that is built into Node. No extra packages.

## Start it

You need Node 22.22.3 or newer (or 24.15, or 26).

```bash
npm install
ADMIN_PASSWORD=choose-your-own npm run server
```

In PowerShell, set the password first: `$env:ADMIN_PASSWORD = 'choose-your-own'; npm run server`

In a second terminal:

```bash
npm start
```

Open http://localhost:4200. The page for the owner is http://localhost:4200/admin.

## Tests

```bash
npm run test:server
npm test
```

## Where to look

| File | What it is |
|---|---|
| `AGENTS.md` | The rules file that the AI reads first |
| `brief.md` | The facts about the bakery |
| `prompts/` | The ten prompts, in the order of the video |
| `ask.mjs` | The small script that sends a prompt file to the AI tool (it needs the `claude` command line tool; the prompts also work by copy and paste in other tools) |
| `shared/` | Products and order rules, used by the page and the server |
| `server/` | Server, login and database |
| `src/app/` | The Angular pages: component, store, service |

## Good to know

- The bakery, the people and the prices are invented.
- The website is for learning. It runs on your own computer and is not ready for the internet as it is: it needs HTTPS, backups and a privacy page first.
- The Angular code was written by an AI, then tested and read by a person, as shown in the video.
