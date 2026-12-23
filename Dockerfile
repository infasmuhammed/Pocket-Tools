# Self-host Pocket Tools: a static site served by nginx, running as a non-root user.
#
#   docker build -t pocket-tools .
#   docker run --rm -p 8080:8080 pocket-tools
#   open http://localhost:8080
#
# Only the public site is copied in (see the COPY lines); repo tooling, tests
# and docs stay out of the image.
FROM nginxinc/nginx-unprivileged:1.27-alpine

# .wasm must be served as application/wasm and .mjs (PDF.js) as JavaScript
# for the PDF tools.
USER root
RUN grep -q 'application/wasm' /etc/nginx/mime.types \
    || sed -i 's#^types {#types {\n    application/wasm wasm;#' /etc/nginx/mime.types \
 && (grep -qE '[[:space:]]mjs[;[:space:]]' /etc/nginx/mime.types \
    || sed -i 's#^types {#types {\n    text/javascript mjs;#' /etc/nginx/mime.types) \
 && rm -f /etc/nginx/conf.d/default.conf \
 && mkdir -p /etc/nginx/snippets
COPY docker/nginx.conf /etc/nginx/conf.d/pocket-tools.conf
COPY docker/pocket-security-headers.conf /etc/nginx/snippets/pocket-security-headers.conf

WORKDIR /usr/share/nginx/html
COPY 404.html robots.txt sitemap.xml sw.js og-image.png apple-touch-icon.png favicon.ico favicon-96x96.png favicon-192x192.png favicon-512x512.png ./
COPY home ./home
COPY apps ./apps
COPY tools ./tools
COPY shared ./shared
COPY sponsor ./sponsor
COPY privacy ./privacy
# pockettools.in counts visits; a self-hosted copy must not call anyone.
COPY docker/strip-analytics.sh /usr/local/bin/strip-analytics.sh
RUN sh /usr/local/bin/strip-analytics.sh /usr/share/nginx/html \
 && chown -R nginx:nginx /usr/share/nginx/html

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/home/ || exit 1
