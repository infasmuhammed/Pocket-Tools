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

### No visit counter

pockettools.in counts visits with Cloudflare Web Analytics. The image doesn't:
`docker/strip-analytics.sh` removes the script from every page during the build
and takes its hosts out of the security policy, so your copy makes no calls to
other websites. It also adds a short note about this to the privacy page. The
rest of that page describes pockettools.in, so edit `privacy/index.html` if your
visitors need your own policy.

If you serve the files without Docker, run the script on a copy of the site
first: `sh docker/strip-analytics.sh /path/to/copy`.

## Keeping it in sync

`docker/nginx.conf` and `docker/pocket-security-headers.conf` mirror the
Cloudflare `_headers` and `_redirects` files, apart from the visit counter's
hosts. `npm test` fails if the CSP or the redirects drift apart, or if a new
public folder isn't copied by the Dockerfile.

## Publishing an image

CI builds and smoke-tests the image on every pull request. To publish it to the
GitHub Container Registry, push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The first published package is private by default. Make it public under
GitHub → your profile → Packages → pocket-tools → Package settings.
