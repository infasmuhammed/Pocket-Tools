# Self-hosting Pocket Tools

Pocket Tools is a static site, so self-hosting means serving files. The Docker
image does that with nginx, with the same security headers, caching rules and
redirects as pockettools.in.

## Run with Docker

```bash
docker build -t pocket-tools .
docker run --rm -p 8080:8080 pocket-tools
```

Open http://localhost:8080. The container runs nginx as a non-root user on port 8080.

Once a version tag is published (see below), you can skip the build:

```bash
docker run --rm -p 8080:8080 ghcr.io/infasmuhammed/pocket-tools:latest
```

### Behind a reverse proxy

Service workers (offline mode and installing the apps) only work over HTTPS or on
`localhost`. Put the container behind a proxy that terminates TLS (Caddy,
Traefik, nginx) and forward to port 8080. Redirects use relative `Location`
headers, so no extra configuration is needed for the host name or port.

## What the image contains

Only the public site: `home/`, `apps/`, `tools/`, `shared/`, `sponsor/`, `privacy/` and the
root files (`404.html`, `sw.js`, icons, `robots.txt`, `sitemap.xml`). Tests,
scripts, docs and repo config are not copied.

`sitemap.xml`, `robots.txt` and the canonical links in each page point at
pockettools.in. Change them if search engines should index your copy.

## Keeping it in sync

`docker/nginx.conf` and `docker/pocket-security-headers.conf` mirror the
Cloudflare `_headers` and `_redirects` files. `npm test` fails if the CSP or the
redirects drift apart, or if a new public folder isn't copied by the Dockerfile.

## Publishing an image

CI builds and smoke-tests the image on every pull request. To publish it to the
GitHub Container Registry, push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The first published package is private by default. Make it public under
GitHub → your profile → Packages → pocket-tools → Package settings.
