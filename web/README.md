# Web dashboard

The browser reads JSON; the server only serves static files. No R, Python,
SMDB credentials, production mounts, or collector source enters the image.

## Local development

```bash
cd web
npm ci
npm run dev
npm run build
```

Local development and ordinary builds use the tracked JSON in `public/`.
The default app path is `/`. Set `BASE_PATH=/controlFreq/` when building for
GitHub Pages; the workflow does this automatically. `VITE_DATA_URL` optionally
sets a separate URL prefix for both the initial and rank-specific JSON requests.
Use a trailing slash, e.g. `/data/`; a different origin must permit CORS.
These are build-time settings.

To try freshly generated data locally, copy only the JSON files from
`../collector/output/current/` into `public/`, then run the app normally. Those
snapshot changes are separate from publishing data to the container.

## Container deployment

Run Compose from the repository root. Set `CONTROLFREQ_DATA_DIR` in `.env` to
an existing absolute directory containing `current` and `releases/`, then run:

```bash
docker compose up --build -d
curl --fail http://127.0.0.1:8080/healthz
curl --fail http://127.0.0.1:8080/data/dashboard-data.json -o /tmp/dashboard-data.json
```

The image builds only `web/`, excludes `public/`, and configures the browser to
load `/data/`. Nginx serves those requests from the read-only mounted
`current/` release and sends `Cache-Control: no-store`. The collector generates
all 11 files before switching the symlink; updates appear without restarting
or rebuilding the container. Reload an open dashboard after a data refresh.
Missing data files return HTTP 404. `/healthz` checks the webserver, so check
the data URL as well when validating deployment.

The default port binding is `127.0.0.1:8080`. Set `CONTROLFREQ_BIND_ADDRESS`
and `CONTROLFREQ_PORT` in `.env` for another interface or port. Configure the
host's reverse proxy to forward the site's root path to this port; the supplied
container serves the application at `/`.

GitHub Pages remains supported through `BASE_PATH=/controlFreq/` and the
tracked snapshot. Its workflow builds `web/` and publishes `web/dist/` only
from `main`. The container data route is independent of Pages.

## Serve at /controlFreq/ on Aegisweb

The existing hostname can serve the dashboard at
`http://aegisweb01fl.unicph.domain/controlFreq/`. A short URL such as
`http://aegisweb01fl/controlFreq/` also works where the short hostname resolves.
The path is case-sensitive.

Build both the asset and JSON URL prefixes into the image, from the repository
root on Aegisweb:

```bash
sudo podman build --format docker \
  --build-arg BASE_PATH=/controlFreq/ \
  --build-arg VITE_DATA_URL=/controlFreq/data/ \
  -t localhost/controlfreq-web -f web/Dockerfile web/
```

`--format docker` preserves the image's HEALTHCHECK under Podman. Recreate the
container using the existing local snapshot mount:

```bash
sudo podman rm -f controlfreq-web
sudo podman run -d --name controlfreq-web \
  -p 127.0.0.1:8080:80 \
  -v /var/lib/controlfreq-data:/srv/controlfreq/data:ro,Z \
  localhost/controlfreq-web
```

The `Z` label is for this local snapshot directory. Review the mount's SELinux
configuration separately when the shared filesystem becomes available.

Configure the host Nginx server in `/etc/nginx/conf.d/controlfreq.conf`:

```nginx
server {
    listen 80;
    server_name aegisweb01fl.unicph.domain aegisweb01fl;

    location = /controlFreq {
        return 301 /controlFreq/;
    }

    location /controlFreq/ {
        proxy_pass http://127.0.0.1:8080/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

The trailing slash on `proxy_pass` removes `/controlFreq/` when forwarding, so
`/controlFreq/data/dashboard-data.json` reaches the container's existing
`/data/dashboard-data.json` route. The container still serves internally at `/`.
On RHEL, install Nginx and enable its SELinux proxy permission before starting:

```bash
sudo dnf install -y nginx
sudo setsebool -P httpd_can_network_connect on
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
curl --fail -H 'Host: aegisweb01fl.unicph.domain' \
  http://127.0.0.1/controlFreq/healthz
curl --fail -H 'Host: aegisweb01fl.unicph.domain' \
  -o /tmp/controlfreq-dashboard-data.json \
  http://127.0.0.1/controlFreq/data/dashboard-data.json
```

Allow HTTP through the intended host/network firewall policy before testing
from another machine. HTTPS requires a certificate for the chosen hostname.
This setup adds no user login requirement.

For Compose, set `CONTROLFREQ_BASE_PATH=/controlFreq/` and
`CONTROLFREQ_DATA_URL=/controlFreq/data/` in `.env`, rebuild, and use the same
host proxy configuration. Both variables default to the original root-path
setup. Prefix changes require rebuilding the image.
