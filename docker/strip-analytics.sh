#!/bin/sh
# Makes a copy of the site ready for self-hosting. The Dockerfile runs this on
# the image's web root; the files in the repo are never changed.
#
#   sh docker/strip-analytics.sh /usr/share/nginx/html
#
# pockettools.in counts visits with Cloudflare Web Analytics. A self-hosted copy
# must not call anyone, so this removes the script tag and its two hosts from
# each page's Content-Security-Policy, and says so on the privacy page.
# Fails if anything is left, so an image with the counter can't be built.
set -eu
root=${1:?usage: strip-analytics.sh <web root>}

note='<p class="section-copy">This is a self-hosted copy. The visit counter described below runs only on pockettools.in: it has been removed from this copy, and the security policy here allows no scripts from other websites. Hosting and server logs are up to whoever runs this copy.</p>'

# edit <file> <sed arguments>: in place, the same with GNU, BSD and BusyBox sed.
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
edit() {
  file=$1
  shift
  sed "$@" "$file" > "$tmp"
  cat "$tmp" > "$file"
}

find "$root" -name '*.html' -exec grep -l 'cloudflareinsights' {} + | while IFS= read -r page; do
  edit "$page" \
    -e '/^ *<script defer src="https:\/\/static\.cloudflareinsights\.com\/[^"]*"[^>]*><\/script> *$/d' \
    -e 's| https://static\.cloudflareinsights\.com||g' \
    -e 's| https://cloudflareinsights\.com||g'
done

edit "$root/privacy/index.html" -e "s|^\( *\)<h2>Your files and text stay on your device</h2>|\1$note\\
\\
&|"

if grep -rl 'cloudflareinsights' "$root"; then
  echo 'strip-analytics: the files above still mention cloudflareinsights' >&2
  exit 1
fi
if ! grep -q 'This is a self-hosted copy' "$root/privacy/index.html"; then
  echo 'strip-analytics: could not add the self-hosting note to the privacy page' >&2
  exit 1
fi
