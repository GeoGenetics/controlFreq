# controlFreq

ControlFreq has two independently runnable parts in one repository:

- [`collector/`](collector/README.md) runs on Dandy, reads SMDB and production
  results, and publishes dashboard JSON.
- [`web/`](web/README.md) contains the React dashboard and a web-only container.
  It reads published JSON and needs no access to production systems.

The boundary is the [JSON contract](DATA_CONTRACT.md). Data can be refreshed
without rebuilding the web image, and the web app can be developed without
running the collector.

## Development branch

This collector/web split is available on the `container-deployment` branch.
Use that branch for the setup below until it is merged into `main`. The GitHub
Pages workflow deploys only from `main`, including manual runs.

## Develop the dashboard

```bash
cd web
npm ci
npm run dev
npm run build
```

The tracked `web/public/dashboard-data*.json` snapshot supports local development
and GitHub Pages. The container excludes that snapshot and reads live JSON
from its mounted data directory instead. [DASHBOARD.md](DASHBOARD.md) describes
the dashboard's views and filters.

## Run the web container

After generating or transferring a JSON release:

```bash
cp .env.example .env
# Set CONTROLFREQ_DATA_DIR in .env to the absolute output path on this host.
docker compose up --build -d
```

By default, the dashboard is available at `http://127.0.0.1:8080/`, suitable for
placing behind the webserver's reverse proxy. Deployment details and direct
network binding are in [web/README.md](web/README.md).

## Install and run the collector with systemd

Any account with access to Dandy, SMDB, and `/datasets/caeg_production` can
install its own collector from GitHub. No existing checkout, generated data,
or previous user's systemd configuration is needed. The service runs as the
account that installs it.

Follow the [fresh-clone setup and operations guide](collector/README.md#run-automatically-with-systemd-on-dandy)
to clone the repository, check dependencies, install the user service, verify
a first refresh, and enable the daily timer. It also covers logs, manual runs,
updates, and removal. Normal operation needs no sudo; enabling execution after
logout may require an administrator, depending on host policy.

The timer runs daily at 03:00–03:10 Europe/Copenhagen. Successful refreshes
publish data under `collector/output/current/`. Point the web container at the
parent `collector/output/` directory, or
[transfer releases to the webserver](collector/README.md#transfer-to-the-webserver).
The web deployment is configured separately.

When changing the JSON format, update the collector and web readers together.
Run `python3 -m unittest discover -s collector/tests` and `npm ci && npm run build`
inside `web/` before merging.
