# Dandy collector

This part runs on Dandy, with access to SMDB and `/datasets/caeg_production`.
It needs no Node, Docker, webserver, or Git credentials. It reads production
results and publishes the JSON consumed by the web app.

## Refresh data

From the repository root on Dandy:

```bash
module load gcc/11.2.0 R/4.3.3
bash collector/scripts/main.sh
# Or choose a shared/export directory:
bash collector/scripts/main.sh --output-dir /path/to/controlfreq-data
```

Requirements: `curl`, `unzip`, `flock`, Python 3.8+, R with `tidyr`, `lubridate`,
`stringr`, `readr`, `dplyr`, and `purrr`, and the `miller/6.16.0` module.
The entry point works from any directory. Relative output paths are resolved
against the caller's directory. Raw SMDB TSVs, control TSVs, and temporary files
stay in `collector/smdb/`, `collector/controls/`, and `collector/tmpdir/`.
These directories and `collector/output/` are ignored by Git.

After successful JSON publication, the refresh deletes older generated
`control_YYYYMMDD_HHMMSS.tsv` files from this collector's `controls/` directory.
It keeps the TSV used for the successful publication. Cleanup does not run if
collection or publication fails. Files newer than the successful TSV, symlinks,
subdirectories, and differently named files are left alone. The original
checkout's `controls/` and the SMDB downloads are not cleaned by this policy.

The default output is `collector/output/`. Each refresh creates a complete set
of 11 JSON files in `output/releases/<unique-release>/`, validates their JSON,
and atomically replaces the relative `output/current` symlink. A failed build
leaves the previous release active. Old releases are retained; remove unused
ones periodically, keeping the target of `current`. Keep the export directory
readable and its parent directories traversable by the webserver user.

To regenerate from an existing TSV without contacting SMDB:

```bash
python3 collector/scripts/publish_dashboard_data.py \
  collector/controls/control_YYYYMMDD_HHMMSS.tsv
```

For a plain set of files without release publication, the original builder is
still available:

```bash
python3 collector/scripts/build_dashboard_data.py /path/to/control.tsv \
  --output /path/to/staging/dashboard-data.json
```

Its default is now `collector/output/dashboard-data.json`; use the publisher
when feeding a running webserver. The former `--push` option is removed: data
updates no longer create Git commits or trigger website builds.

## Run automatically with systemd on Dandy

Install this as a **user service**, using the account that will own and run
the collector. The commands below run on your chosen Dandy collector host
(for example, `dandycomp07fl.unicph.domain`), without sudo unless host policy
requires administrator help to enable lingering. User services and timers
belong to an account on a particular host: run all setup and operations
commands as that account on the same host.

You need GitHub repository access, read access to `/datasets/caeg_production`,
network access to SMDB, and a writable deployment directory. The supplied
wrapper initialises `/etc/profile.d/modules.sh` and loads `gcc/11.2.0`,
`R/4.3.3`, and `python/3.10.18`; the collector also loads `miller/6.16.0`.
The R packages listed under [Refresh data](#refresh-data) must be available
to your account. Node and Docker are not required for the collector.

### 1. Clone from GitHub

Choose a permanent directory you own. This example uses `$HOME/controlFreq`;
replace it with an absolute project path if preferred. Keep the checkout in
place while the service uses it. No files from a previous installation are
required: the first successful refresh downloads and builds fresh data.

```bash
# Run in Bash on the collector host.
# While this split is on container-deployment, select that branch explicitly.
git clone --branch container-deployment https://github.com/GeoGenetics/controlFreq.git "$HOME/controlFreq"
cd "$HOME/controlFreq"
```

Once this layout is merged into `main`, new installations can omit
`--branch container-deployment`.

### 2. Check dependencies

From the cloned repository root:

```bash
bash collector/scripts/run-systemd.sh --check
```

This checks the modules, commands, and R packages without fetching production
data. Resolve any missing dependencies before continuing. For example, if R
packages are missing, install them in a personal R library visible to
noninteractive R sessions, or ask the host's software maintainer for help.
The full refresh below also checks that your account can reach SMDB and read
production results.

### 3. Install the user service

From the cloned repository root, generate configuration with your checkout's
absolute path. No username needs to be edited in the unit files.

```bash
repo_dir="$(pwd -P)"
mkdir -p ~/.config/systemd/user ~/.config/controlfreq
cp collector/systemd/controlfreq-collector.{service,timer} ~/.config/systemd/user/
cat > ~/.config/controlfreq/collector.env <<EOF
CONTROLFREQ_REPO="$repo_dir"
CONTROLFREQ_OUTPUT_DIR="$repo_dir/collector/output"
EOF
chmod 600 ~/.config/controlfreq/collector.env
systemctl --user daemon-reload
```

To publish elsewhere, set `CONTROLFREQ_OUTPUT_DIR` in
`~/.config/controlfreq/collector.env` to a writable absolute directory.
`collector/systemd/collector.env.example` documents the same settings. The
service reads this file on each invocation; it does not source shell profiles.

Enable lingering so the user timer can run after logout and start at boot:

```bash
loginctl enable-linger "$(id -un)"
loginctl show-user "$(id -un)" -p Linger
```

Expect `Linger=yes`. If permission is denied, ask an administrator to enable
lingering for your account **on this collector host**. You can still test the
service while logged in, but unattended operation requires lingering. If
`systemctl --user` cannot connect to the bus, log in directly as the intended
account on that host and retry.

### 4. Verify a first refresh, then enable the schedule

```bash
# Wait for the first refresh to finish; this can take several minutes.
systemctl --user start controlfreq-collector.service
systemctl --user status controlfreq-collector.service --no-pager
# Run from the cloned repository root:
tail -n 50 collector/logs/collector.log
```

The service is a oneshot job: `inactive (dead)` is normal after completion.
Confirm `status=0/SUCCESS`, a new `Published dashboard data:` line in the log,
and a fresh UTC `generatedAt` timestamp in
`collector/output/current/dashboard-data.json` (or your configured output
directory). A successful dependency check or scheduled trigger alone does
not prove that data was published. Failures do not send automatic notifications.

After a successful refresh, enable the daily timer:

```bash
systemctl --user enable --now controlfreq-collector.timer
systemctl --user list-timers controlfreq-collector.timer --no-pager
```

The timer runs daily at 03:00 Europe/Copenhagen with up to ten minutes of
randomized delay. `Persistent=true` catches up missed runs when the timer
starts, so enabling it may trigger an immediate refresh. When replacing an
older deployment, have its owner disable the old timer before enabling this
one. Locks protect only runs sharing this checkout, not separate installations.

### Day-to-day use

Run systemd commands as the installing account on the collector host. Run
relative file commands from the cloned repository root.

```bash
# Check the next automatic run and the last/current refresh:
systemctl --user list-timers controlfreq-collector.timer --no-pager
systemctl --user status controlfreq-collector.service --no-pager

# Start a refresh in the background:
systemctl --user start --no-block controlfreq-collector.service

# Follow local logs (available even when journal access is restricted):
tail -f collector/logs/collector.log
# Where journal access is permitted:
journalctl --user -u controlfreq-collector.service -n 100

# Stop future scheduled refreshes; a running refresh is left to finish:
systemctl --user disable --now controlfreq-collector.timer
# Resume the schedule:
systemctl --user enable --now controlfreq-collector.timer
```

A refresh may run for up to 12 hours. A lock in
`collector/tmpdir/collector.lock` skips overlapping refreshes in this checkout.
Failures leave the previously published JSON active. The logs and generated
data are ignored by Git and stay on the collector host; refreshing does not
push anything to GitHub. Connect the web deployment using
[Transfer to the webserver](#transfer-to-the-webserver).

For a foreground refresh with the service's module setup, run from the
repository root. If you configured a different output directory, pass it via
the environment:

```bash
bash collector/scripts/run-systemd.sh
# With a custom output directory:
# CONTROLFREQ_OUTPUT_DIR=/absolute/path/to/data bash collector/scripts/run-systemd.sh
```

### Update from GitHub

From the cloned repository root, when no refresh is running:

```bash
systemctl --user disable --now controlfreq-collector.timer
# Check status and wait for any active refresh to finish before pulling:
systemctl --user status controlfreq-collector.service --no-pager
```

Then update the checkout and installed unit files. Keep your existing
`~/.config/controlfreq/collector.env` so your chosen paths are preserved.

```bash
git pull --ff-only
bash collector/scripts/run-systemd.sh --check
cp collector/systemd/controlfreq-collector.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start controlfreq-collector.service
# After confirming successful publication as above:
systemctl --user enable --now controlfreq-collector.timer
```

If a step fails, resolve the failure before re-enabling the schedule.

### Change the schedule or recover missing units

Use `systemctl --user edit controlfreq-collector.timer` to change the schedule.
For example, enter:

```ini
[Timer]
OnCalendar=
OnCalendar=*-*-* 06:00:00 Europe/Copenhagen
```

The empty `OnCalendar=` clears the default calendar. Apply the change with
`systemctl --user daemon-reload` and
`systemctl --user restart controlfreq-collector.timer`.

If systemd reports that the units cannot be found even though they exist in
`~/.config/systemd/user/`, run:

```bash
systemctl --user daemon-reload
systemctl --user enable --now controlfreq-collector.timer
systemctl --user list-timers controlfreq-collector.timer --no-pager
```

### Remove an installation

Before deleting the checkout, disable the timer and stop any running refresh.
Stopping a refresh interrupts its work; the last completed release stays active.

```bash
systemctl --user disable --now controlfreq-collector.timer
systemctl --user stop controlfreq-collector.service
rm -f ~/.config/systemd/user/controlfreq-collector.{service,timer}
rm -rf ~/.config/systemd/user/controlfreq-collector.{service,timer}.d
rm -f ~/.config/controlfreq/collector.env
systemctl --user daemon-reload
```

The checkout and generated data can then be removed when no web deployment
still depends on them. Leave lingering enabled if other user services need it.

## Transfer to the webserver

If both machines see the same export directory, mount that directory into the
web container. Otherwise copy each completed release first, then switch
`current` on the webserver. For example, from Dandy, with the destination parent
already created and `WEB_HOST` set to your SSH destination:

```bash
release=$(basename "$(readlink collector/output/current)")
rsync -a "collector/output/releases/$release" "$WEB_HOST:/srv/controlfreq/data/releases/"
ssh "$WEB_HOST" "ln -s releases/$release /srv/controlfreq/data/.current-$release && mv -Tf /srv/controlfreq/data/.current-$release /srv/controlfreq/data/current"
```

Mount the parent directory containing both `releases/` and `current`, so the
container sees updates to the symlink. Do not copy files one by one into the
active release. Transfer is intentionally explicit; no remote upload or
production refresh runs merely by starting the web app.

See [the JSON contract](../DATA_CONTRACT.md) and [web deployment](../web/README.md).

## How controls are found


`scripts/main.sh` downloads the merged SMDB table from the internal SMDB service. `scripts/getControls.R` reads that table and identifies controls using `robot_sample_id` and `archive_sample_id`. It uses the robot ID when present, otherwise the archive ID, as `control_id`. The matching is case-insensitive:

| ID pattern | Stored `control_type` |
| --- | --- |
| `robot_sample_id` starts with `ExrNTC` | `Extraction_Negative` |
| `robot_sample_id` starts with `ExrPTC` | `Extraction_Positive` |
| `robot_sample_id` starts with `LibNTC` | `Library_Negative` |
| `robot_sample_id` starts with `LibPTC` | `Library_Positive` |
| Otherwise, `control_id` contains `SmplNTC` | `Sample_Negative` |

Rows without a match or a `library_id` are discarded. The prefix checks take priority over `SmplNTC`. For Exr/Lib IDs, the eight digits after the prefix are interpreted as `YYMMDDNN`: the first six give the control date and the last two identify the control on that day. If the ID does not yield a date, including for `SmplNTC`, the script uses `robot_sample_sampling_date`. It keeps distinct combinations of library ID, control ID, type, and date.

To locate the sequencing results, `getControls.R` passes those library IDs to `scripts/findLibrary.sh`. That helper loads Miller, selects the last filename matching each of `/datasets/caeg_production/_STATS/20*.fastq.tsv` and `20*.prod.tsv`, joins the catalogs on `library`, `date`, and `flowcell`, then selects the requested libraries. The control rows are joined to those catalog results by library ID; entries with `results_wf` equal to `ARCHIVE` are excluded. A library can have more than one matched run, so it can produce multiple result rows.

For each remaining result path, the extractor looks for `results/metadmg/aggregate/Lib_<library_id>_collapsed.stat.gz` and `results/prefilter_metadmg/aggregate/Lib_<library_id>_collapsed.stat.gz`. Existing files contribute taxonomic rows labeled `EUKARYOTE` or `PREFILTER`. Controls without a matching statistics file remain in the control TSV with no read count. `scripts/build_dashboard_data.py` then includes only negative controls with a non-missing control date, numeric read count, and a supported taxonomic rank; PREFILTER rows also need a Bacteria or Archaea lineage. If an expected control is absent, check its SMDB IDs and `library_id`, run `bash scripts/findLibrary.sh LIBRARY_ID` to inspect the catalog match, and check the expected statistics paths. If control IDs or production catalog paths change, update `getControls.R` or `findLibrary.sh` accordingly.
