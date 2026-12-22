---
name: docker-debug-container
description: Finds why a Docker container exits, restarts in a loop, hangs, runs out of memory or cannot reach another service. Use for exit codes 1, 125, 126, 127, 137, 139 or 143, "exec format error", "no such file or directory" on an entrypoint, "connection refused" or "could not translate host name" between containers, an unhealthy status, or a published port that does not answer.
license: MIT
---

# Debug a Docker container

The evidence is in the stopped container, and the usual reflex (`down`, `prune`, rebuild) destroys it. Collect first, change second.

## 1. Collect before touching anything

```bash
docker compose ps -a
docker compose logs --timestamps --tail=200 SERVICE
docker inspect CONTAINER --format 'exit={{.State.ExitCode}} oom={{.State.OOMKilled}} err={{.State.Error}} restarts={{.RestartCount}} start={{.State.StartedAt}} end={{.State.FinishedAt}}'
docker inspect CONTAINER --format '{{json .State.Health}}'
docker events --since 30m --until 0s --filter container=CONTAINER
```

`docker inspect` without a format prints every environment variable, including passwords. Do not paste it whole into a ticket.

The gap between start and end is a strong clue. Under a second means the command or a file is wrong. Exactly 10 seconds after a stop means the process ignored the stop signal.

## 2. Read the exit code

| Code | Meaning | Look at |
| --- | --- | --- |
| 0 | The main process finished | The command runs in the background. It must stay in the foreground |
| 1 or other small number | The application failed | Its log, config, missing environment variable |
| 125 | Docker refused to start it | Bad flag, name or port already in use |
| 126 | Found but not executable | File mode, or a `noexec` mount |
| 127 | Command not found | `PATH`, a typo, or a missing shell |
| 137 | Killed with SIGKILL | `oom=true` means memory. `oom=false` often means a stop that timed out, or the host's own OOM killer: check `dmesg -T` |
| 139 | Segmentation fault | Native extension, wrong libc, CPU architecture |
| 143 | Stopped with SIGTERM | Normal stop. Ask who sent it |

Two messages mislead people:

- `exec /entrypoint.sh: no such file or directory` when the file exists: the shebang line ends in CRLF, or it names a shell the image does not have.
- `exec format error`: an image built for another CPU (`docker image inspect IMAGE --format '{{.Architecture}}'`), or a script without a shebang.

## 3. Get inside

Running container:

```bash
docker compose exec SERVICE sh
docker top CONTAINER
```

A container that dies at once: start the same image and mounts with a different command.

```bash
docker compose run --rm --no-deps --entrypoint sh SERVICE
```

Then run the original command by hand and watch it fail. To read a file from a stopped container without starting it, use `docker cp CONTAINER:/path/file .`.

No shell in the image: attach a toolbox to its namespaces.

```bash
docker run --rm -it --network container:NAME --pid container:NAME nicolaka/netshoot
```

## 4. Connection problems, in order

Stop at the first step that fails.

1. **Right name and port?** Between containers use the service name and the container port. `localhost` is the container itself. The published port (left side of `8080:80`) is only for the host.
2. **Same network?** `docker network inspect NETWORK --format '{{range .Containers}}{{.Name}} {{end}}'`. Two Compose projects do not share a network by default. Names are not resolved on the default `bridge` network.
3. **Does the name resolve?** `docker compose exec app getent hosts mysql`
4. **Is the target listening on all interfaces?** `ss -ltnp` inside the target. A dev server bound to `127.0.0.1` refuses other containers. Bind it to `0.0.0.0` inside the container and restrict exposure at the published port.
5. **Was it ready yet?** If a retry a few seconds later works, it is a start order problem. Add a health check with `condition: service_healthy`, and a retry in the app, because the database can also restart later.
6. **Application login?** `Access denied` means the network is fine. Stop checking the network.

| Result | Meaning |
| --- | --- |
| Name does not resolve | Wrong network, wrong name, or the target is not running |
| Refused immediately | Nothing listens on that address and port |
| Times out | Firewall, wrong IP, or a routing or VPN subnet clash |
| 502 from Nginx after recreating the app container | Nginx kept the old IP. Reload it, then use a `resolver` |

To reach a service on the host itself, use `host.docker.internal`. On Linux it needs `extra_hosts: ["host.docker.internal:host-gateway"]`, and the host service must not listen only on `127.0.0.1`.

## 5. Hangs, memory and disk

- **Hangs on stop:** the app runs as a child of `sh -c` and never gets the signal. Use the array form of `CMD`, `exec "$@"` at the end of entrypoint scripts, and `init: true` for workers.
- **Hangs while running:** `docker stats --no-stream`, then `docker top`. High CPU is a loop. No CPU is usually a wait on a lock, DNS or a remote call without a timeout.
- **Memory:** compare the limit with the real need before raising it. For PHP-FPM the need is about `pm.max_children` times the memory of one worker.
- **Unhealthy but works:** run the health command by hand with `docker compose exec`. Often the image has no `curl`.
- **Disk:** `docker system df -v`. Unrotated `json-file` logs and build cache are the common causes.

## 6. Do not make it worse

- `docker compose down -v` deletes named volumes, which is where the database lives. Never use it as a troubleshooting step.
- `docker system prune -a` removes the image you would roll back to.
- A fix made with `docker exec` disappears when the container is recreated. Use it to confirm a theory, then change the Dockerfile or Compose file.
- `restart: always` hides crashes. Check `RestartCount` even when the status says running.

## 7. Prove the fix

Rebuild and recreate the service with `docker compose up -d --build --force-recreate --wait SERVICE` (drop `--build` if only the Compose file changed), repeat the failing action, then check that `RestartCount` stays 0 and the health status is `healthy` after a few minutes. If the cause was start order, test with a full `down` and `up` (without `-v`). A changed Dockerfile or Compose file counts as fixed only after it was built and run like this; if you could not run Docker, say the fix is untested.

## Report

Give the cause in one sentence, the evidence line that proves it (exit code, log line or failed connection step), the file changed, and what you checked afterwards. Ask before restarting, recreating or removing anything on a live server.
