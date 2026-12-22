---
name: cpanel-node-app
description: Runs a Node.js app such as Express or Next.js on cPanel through Phusion Passenger, using Application Manager or the CloudLinux "Setup Node.js App" screen. Use when a Node app on shared hosting shows a 503, "Web application could not be started", ERR_REQUIRE_ESM, "listen() was called more than once", npm runs out of memory, changes do not appear after upload, or background timers stop.
license: MIT
---

# Node apps under cPanel

On cPanel the app does not run as a server you start. Passenger starts it on demand, chooses where it listens, and stops it when idle. Most failures come from code or habits that assume `node server.js` is running forever.

## 1. Find out which system the host has

| What the user sees in cPanel | What it is |
| --- | --- |
| Software, Application Manager | cPanel's own tool. The server uses one installed Node version for all apps |
| Software, Setup Node.js App | CloudLinux Node.js Selector. Each app chooses a version and has its own environment |
| Web Apps in the Meridian theme | Newer cPanel (version 138 and later). Follow cPanel's own guide for it |
| None of these | The plan has no Node. Do not work around it with a background process; hosts kill it |

Then collect the Node version offered (Node 20 reached end of life in April 2026; prefer 22 or newer), the memory limit of the plan, and whether there is Terminal or SSH.

Check early whether this hosting fits. Long-lived WebSocket servers, queue workers and large server-side builds belong on a VPS. Tell the user now, not after two days of work.

## 2. Make the app fit Passenger

- **Startup file.** Application Manager looks for `app.js` in the application root. Another name needs an Apache include file, which only the host can add, so a small `app.js` is simpler. The Selector screen lets you name the file.
- **Listening.** Call `listen()` once. Passenger hooks the first `http.Server` that listens and ignores the port number. A second server, such as metrics or a socket on another port, fails. An app that never reaches `listen()` times out at start.
- **ES modules.** Passenger loads the startup file with `require`. If an ESM entry fails with `ERR_REQUIRE_ESM` or `ERR_REQUIRE_ASYNC_MODULE`, keep a CommonJS wrapper as the startup file:

```js
// app.js, with no "type": "module" in this folder's package.json
import('./server.mjs').catch((error) => {
  console.error('startup failed', error);
  process.exit(1);
});
```

  The real entry is named `.mjs`, so the package no longer needs `"type": "module"`. In the Selector you can name the wrapper `app.cjs` instead.
- **Paths.** The working directory is not guaranteed. Build file paths from `__dirname` or `import.meta.dirname`.
- **Behind a proxy.** TLS ends at the web server. In Express set `app.set('trust proxy', 1)`, or secure cookies and redirects to HTTPS go wrong.
- **State.** Passenger can run several processes and restart any of them. Keep sessions, rate limits and locks in a database, not in memory.

## 3. Lay out the files

```text
/home/user/shop-api/        application root, outside public_html
  app.js                    startup file
  package.json, package-lock.json
  tmp/restart.txt           touch to restart
/home/user/public_html/     never put the source or .env here
```

The application path is given relative to the home directory. A root inside a web directory lets visitors download the source if Passenger is off for any reason.

Set secrets in the environment variables section of the screen. cPanel's tool needs the host to have installed `mod_env` for that. In the Selector, the web server block written into the domain's `.htaccess` belongs to the tool: do not delete or hand-edit it when another app or a redirect plugin changes that file.

## 4. Install and build

Install with the app's own Node, not the system one.

- **Application Manager:** `export PATH=/opt/cpanel/ea-nodejs22/bin:$PATH`, then `npm ci --omit=dev`.
- **Selector:** run the `source .../activate` command shown at the top of the app's screen first. The tool manages `node_modules` itself, so delete an uploaded `node_modules` and use Run NPM Install or the activated shell.

Build elsewhere. TypeScript, Vite and Next.js builds often exceed shared memory limits and die with `Killed` or `ENOMEM`. Build in CI or locally and upload the output. Never upload `node_modules` from Windows or macOS when any package has a native part (`sharp`, `bcrypt`, `better-sqlite3`): the binary is for the wrong system.

For Next.js, set `output: 'standalone'` and upload `.next/standalone`, then copy `.next/static` and `public` into it. The generated `server.js` does not include them, and the usual symptom is a page without styles.

## 5. Restart after every change

```bash
cd ~/shop-api && mkdir -p tmp && touch tmp/restart.txt
curl -s -o /dev/null -w '%{http_code} %{time_total}\n' https://api.example.com/health
```

The restart happens on the next request, so send one. Editing files without the touch leaves old code running. Environment changes also need a restart.

## 6. Work that must run without visitors

Passenger stops a process after 300 seconds without traffic by default. `setInterval`, `node-cron` and in-process queues therefore stop at night, and with several processes they run more than once by day. Move that work to a script started by a cPanel cron job, using the full path to Node. Do not keep the app awake by pinging it and call that a scheduler.

## 7. Debug in this order

1. Run the app by hand in the shell with the same Node: `node app.js`. Missing modules, bad syntax and missing variables show at once. Stop it afterwards.
2. Read the logs: `logs/` or `stderr.log` in the application root, then cPanel Errors.
3. Compare versions: `node -v` in the shell against the version on the screen.
4. Check that the app's domain and base URL match the routes. An app registered at `/api` can receive the prefix in `req.url`; log one request instead of guessing.
5. Works on HTTP but not HTTPS on an addon domain: the include file for port 443 is missing. The host must add it.
6. 503 only under load: the account hit its process or memory limit. Check Resource Usage before changing code.

## Report

State which system the host uses, the Node version, application root, startup file and URL, where secrets are set, how to restart, and what was moved to cron. Say plainly if the app needs features this hosting cannot give. Ask before restarting or replacing a live app.
