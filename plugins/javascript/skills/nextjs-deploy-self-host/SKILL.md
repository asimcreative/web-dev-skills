---
name: nextjs-deploy-self-host
description: Runs a Next.js app on your own Linux server or container with next start or standalone output, including static files, build-time and runtime environment variables, native image binaries, Nginx streaming, several instances and restarts that do not drop requests. Use when a self-hosted page loads without styles, _next/static returns 404, env changes do nothing, sharp fails to load, "Failed to find Server Action" appears, or loading states arrive all at once. For cPanel use cpanel-node-app.
license: MIT
---

# Next.js on your own server

`next build` and `next start` work on the first try. The faults appear later: pages without styles after copying the standalone folder, values frozen at build time, a `sharp` binary for the wrong system, streaming held back by Nginx, and restarts that refuse connections.

## 1. Facts to collect

- Installed version, and `guides/self-hosting.md` plus `config/next-config-js/output.md` under `node_modules/next/dist/docs/`. Standalone behavior changed within 16.x.
- Target: a VPS with systemd, a container platform, or shared hosting (then use cpanel-node-app).
- Production OS, CPU and C library: Ubuntu or Debian (glibc), Alpine (musl), x64 or arm64. Also where the build runs. A small server often cannot build at all; builds need far more memory than serving.
- One instance or several, and whether a CDN sits in front.
- Features in use: Server Actions, `revalidate` or tags, `next/image`, `proxy.ts`, `after()`, cookies. They decide whether a static export is possible.

## 2. Choose the output

| Option | Fits when | What ships |
| --- | --- | --- |
| `output: 'export'` | No request-time features: no Server Actions, cookies, ISR, proxy, default image loader, or dynamic routes without `generateStaticParams` | `out/` to any static host or Nginx `root` |
| `next start` | The server builds the app itself or keeps full `node_modules` | Whole project |
| `output: 'standalone'` | CI-built artifacts, containers, small servers | `.next/standalone` plus static files |

With `output: 'standalone'`, `next start` prints a warning. Run `node server.js` from the standalone folder.

## 3. Build once and assemble the artifact

Build on the same OS, CPU and libc as production: in Linux CI or inside the image build. The standalone folder copies the build machine's native packages; a Windows build ships `@img/sharp-win32-x64`, which a Linux server cannot load.

```bash
npm ci
npx next build
cp -r public .next/standalone/
mkdir -p .next/standalone/.next && cp -r .next/static .next/standalone/.next/
ls -a .next/standalone
tar -czf "release-$(git rev-parse --short HEAD).tgz" -C .next/standalone .
```

- **`server.js` does not include `public` or `.next/static`.** Without the copy every script and stylesheet request fails and pages render unstyled.
- **Recent 16.x versions copy `.env` and `.env.production` into the standalone folder** as runtime defaults; `.env.local` is not copied. Keep secrets out of those files, or delete the copies after the build and pass every variable when the server starts.
- **`next.config` is read at build time** and written into `server.js`. A config change needs a rebuild.
- **Files read at runtime** are found by tracing. `server.js` changes into its own folder, so `process.cwd()` is the standalone folder. Check that `content/`, fonts or templates exist in the artifact; add `outputFileTracingIncludes` for paths built from variables.
- In a monorepo, set `outputFileTracingRoot`; `server.js` then sits under `.next/standalone/<app path>/`.

## 4. Build time or run time

- `NEXT_PUBLIC_*` values are replaced in the code during the build, in client and server code alike. Changing them when the server starts does nothing.
- Prerendered pages, `robots.ts` and `sitemap.ts` keep the server variables of the build. Only request-time code (after `await connection()`, `cookies()` or `headers()`) reads the running server's environment.
- If one artifact is promoted from staging to production, search for every build-time read before calling it environment neutral.

## 5. Run it

```ini
[Service]
Type=exec
User=web
WorkingDirectory=/srv/shop/current
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1 KEEP_ALIVE_TIMEOUT=65000
EnvironmentFile=/etc/shop/shop.env
ExecStart=/usr/bin/node server.js
Restart=always
TimeoutStopSec=30
```

- `server.js` listens on `HOSTNAME`, default `0.0.0.0`, and `next start` defaults to all interfaces too. Behind Nginx bind to `127.0.0.1`, or port 3000 is open to the internet if the firewall allows it.
- Containers get `HOSTNAME` set to their own host name, so `server.js` listens only on that address and health checks against `localhost` fail. Set `HOSTNAME=0.0.0.0` in the image.
- Keep-alive: set `KEEP_ALIVE_TIMEOUT` (standalone) or `--keepAliveTimeout` (`next start`) above the proxy's upstream idle timeout. A shorter one gives occasional 502s on reused connections.
- Start `node` directly, not `npm start`, so stop signals reach the server. Unit details are in linux-systemd-service.
- Set `poweredByHeader: false` to drop `X-Powered-By: Next.js`.

## 6. Behind Nginx

- Nginx buffers proxied responses, so `loading.js` and Suspense fallbacks arrive together with the finished page. Send `X-Accel-Buffering: no` from `headers()` in `next.config`, or turn off `proxy_buffering` for the app's location.
- Uploads hit two limits: Nginx `client_max_body_size` (1 MB by default) and Server Actions `experimental.serverActions.bodySizeLimit` (1 MB by default). Raise both together.
- Files under `/_next/static/` already get `Cache-Control: public, max-age=31536000, immutable`. Nginx may serve them from disk, but never cache HTML pages for a long time.
- Pass `Host`, `X-Forwarded-For` and `X-Forwarded-Proto`. Server blocks are in nginx-site-config.

## 7. Several instances or rolling releases

- Copy the same build to every instance. The Server Actions encryption key is created per build, so instances built separately reject each other's actions with "Failed to find Server Action". If separate builds cannot be avoided, give each build the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (base64, 16, 24 or 32 bytes).
- Set `deploymentId` per release. A browser still holding the old release then reloads instead of breaking on missing chunks. Which wins between `deploymentId` and `NEXT_DEPLOYMENT_ID` changed within 16.x; set only one.
- Page and data caches live on each instance, and `revalidateTag` clears only the instance that ran it. A shared cache needs a cache handler; see nextjs-caching.
- Optimized images are cached under `.next/cache/images` inside the release, so each new release starts cold. Since 16.1.7, without `images.maximumDiskCacheSize` the cache may use half of the disk space free at startup; set a limit on small servers.
- Image quality values must be listed in `images.qualities`; the default allows only 75, and other values return 400.

## 8. Restarts

On `SIGTERM` the standalone server stops accepting connections at once, finishes requests in flight, then exits. It does not fail a health check first, so restarting a single instance refuses connections for a moment and Nginx returns 502. For no dropped requests, start the new release on a second port, check it, switch the Nginx upstream, reload Nginx, then stop the old process with a stop timeout above the longest request. The release layout is in zero-downtime-deploy.

Add a health route at `app/api/health/route.ts` that returns JSON with `Cache-Control: no-store`. GET route handlers render per request by default in 16; confirm `ƒ` in the route table. Leave the database out of it unless a database outage should take the instance out of rotation.

## 9. Prove it

```bash
PORT=3100 HOSTNAME=127.0.0.1 node server.js &
sleep 2
BASE=http://127.0.0.1:3100
curl -s -o /dev/null -w 'health %{http_code}\n' "$BASE/api/health"
ASSET=$(curl -s "$BASE/" | grep -o '/_next/static/[^"]*\.js' | head -1)
curl -sI "$BASE$ASSET" | grep -i -E '^HTTP|cache-control'
curl -s -o /dev/null -w 'image %{http_code}\n' "$BASE/_next/image?url=%2Flogo.png&w=640&q=75"
curl -sI "$BASE/" | grep -i -E 'x-powered-by|cache-control'
ss -ltnp | grep 3100
kill %1
```

Use a real file from `public/` for the image check; a 200 proves `sharp` loads on this system. Then load a page through Nginx and watch a `loading.js` state appear before the content.

## Report

Give the output mode, where and on which OS it builds, the artifact contents, which variables are build-time and which run-time, the listen address, the proxy settings changed, the restart method and the check results. Deploying, restarting production, changing Nginx on a live server and deleting old releases need the user's approval.
