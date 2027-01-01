# Self-hosting with Docker

The image serves the same static build as GitHub Pages. There is no backend: requirements stay in each user's browser (IndexedDB), and the server only delivers files.

## Image

- Build: `node:lts-alpine` runs `npm ci` and `npm run build`. Runtime: `caddy:2-alpine` serving `/srv` on port 8080.
- Runs as UID 1000, works with a read-only root filesystem (Caddy state in `/tmp`), admin API off, no automatic HTTPS inside the container.
- Headers (`docker/Caddyfile`): the same Content Security Policy as the `<meta>` tag plus `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP. `index.html` and `theme.js` are `no-cache`; hashed `/assets/*` are cached as immutable.
- Published as `ghcr.io/morten-arntun/requirements-library:<version>` and `:latest` on each release ([releases.md](releases.md)).

## HTTPS

Browsers allow the linked library file (File System Access API) only in a secure context: HTTPS or `localhost`. For use from other machines, put HTTPS in front: the `https` profile in `docker-compose.yml` (`docker/Caddyfile.https`, Let's Encrypt for a public name or `tls internal` on a LAN), or your existing reverse proxy.

## Data when switching host

Browser storage is per origin. GitHub Pages, `http://localhost:8080` and `https://krav.example.no` are separate libraries. Move data with a backup export and import, or point the new origin to the same linked library file.

## Local build

```sh
docker build -t kravbibliotek --build-arg VERSION=dev .
docker run --rm -p 8080:8080 --read-only --tmpfs /tmp kravbibliotek
```

Podman works the same way (`podman build`, `podman run`).
