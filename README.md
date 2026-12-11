# Family Hub

Family Hub is a private household command center for day-to-day life: bills,
home upkeep, documents, notes, and the things a household needs to remember
without spreading them across text threads and random folders.

## Status

Production app with a private login and a read-only public demo mode. The repo
is designed to show both the product surface and the operational path from local
development to a VPS deployment.

## What It Does

- `Today` shows the next seven days. Select a date to add a task, drag a task onto another day, or use its calendar button to move it.
- `Bills` tracks payment status, recurrence, subscriptions, and autopay.
- `Household` brings tasks, item reminders, checklists, and notes together.
- `Documents` stores files and tracks expiration dates.
- Search across all four sections with the magnifying glass or Cmd/Ctrl + K.
- Password-protected access with first-user setup on a fresh database
- Read-only demo mode with synthetic sample data for portfolio links
- SQLite persistence and local file storage for uploaded documents

## Household

The overview shows active tasks, items and notes. Use the Tasks, Notes and Items
tabs to focus on one kind of record. History collects completed tasks, past items
and archived notes. The previous `#notes` link still opens Household’s Notes tab.

Write a checklist with one item per line. Checking a line saves its state in the
note text as `[x]` or `[ ]`. **Create task** opens a draft with the note’s title,
text and active family members. Saving creates an independent task and leaves the
note intact.

## Family and files

Open the profile menu in the upper right and select **Add person** to create a
profile with a name and optional relationship. Use **Manage family** to edit or
archive people. **Show records for** filters every section by person. Select
**Everyone** or clear the active filter to include unassigned records.
A profile is a way to organize records. Anyone with the household login can still
view all records. Archiving a person keeps existing links and removes them from
new assignments.

A bill has one optional payer and can cover several people. Tasks and household
items can have multiple assignees. Selecting a person before creating a bill
preselects them as a beneficiary. Existing free-text responsibility labels are
kept until edited. The 30-day total counts the next open payment per bill, by
currency, and excludes overdue bills and amounts that are unknown.

Start a bill with a statement or attach a file while editing it. Each attachment
is a separate document linked to the bill and copies its people at upload time.
Later edits to those people links are independent. Deleting a bill keeps its files.
Documents can also be uploaded independently and linked to a bill later.
Uploads accept one file at a time up to 25 MB. The demo can preview local
file selection but cannot upload or download files.

## Architecture

```mermaid
flowchart LR
    Browser["React + Vite client"] --> API["Express server"]
    API --> Auth["Session + password auth"]
    API --> DB[("SQLite database")]
    API --> Files["Local uploaded files"]
    API --> Demo["Synthetic demo data"]
    Docker["Docker Compose"] --> API
    Caddy["Shared Caddy HTTPS proxy"] --> Docker
```

The application runs as one Express process in production. It serves the built
frontend, handles same-origin API requests, stores structured data in SQLite,
and stores uploaded files on a mounted data volume.

## Stack

- Frontend: React, Vite, TypeScript, CSS
- Backend: Node.js, Express
- Data: SQLite through `better-sqlite3`
- Storage: local filesystem uploads
- Deployment: Docker Compose behind Caddy on a VPS
- Testing: Node test runner for backend API coverage

## Local Development

The shared Docker contract is:

```bash
make local-up
make local-test
make local-down
make staging-test
make production-validate
```

`compose.yml` defines the application and the local, staging, and production
files add only environment-specific ports, storage, and networks.

Install dependencies:

```bash
npm install
```

Run the backend and frontend in separate terminals:

```bash
npm run dev:server
```

```bash
npm run dev
```

Open `http://localhost:5173`.

### One-command full local testing

To build and run the complete application in normal authenticated mode:

```bash
npm run local:test
```

Then open `http://127.0.0.1:8787`. On the first run, the login screen asks you
to create the first household account. This is **not demo mode**: bills, tasks,
items, notes, document uploads, edits, recurring actions, and deletes are all
enabled. A small set of editable sample records is inserted when the local
database is empty.

The command:

- installs dependencies when `node_modules` is missing
- runs TypeScript validation and builds the production client
- starts the real Express API and React application together
- stores its isolated database and uploads under `data/local-test`
- preserves that data between runs

Stop it with `Ctrl+C`. To use another port or data directory:

```bash
PORT=8891 npm run local:test
DATA_DIR=/tmp/family-hub-test npm run local:test
```

Do not add `?demo=1` to the URL when testing editable behavior.

For a production-style local run:

```bash
npm run build
npm start
```

Open `http://localhost:8787`.

## Demo Mode

The login page supports a read-only demo query string:

```text
https://family.bghimire.com/login?demo=1
```

Demo mode:

- uses synthetic sample bills, tasks, documents, items, and notes
- never reads real household data
- blocks non-GET `/api/*` requests with `403`
- hides add, edit, delete, and upload controls

## Verification

Run backend API tests:

```bash
npm run test:e2e
```

Run a production build:

```bash
npm run build
```

Health check:

```bash
curl -f http://localhost:8787/api/health
```

## Deployment

Production deployment uses the shared VPS infrastructure repo:

- Infrastructure runbook: `https://github.com/biswashghi/hetzner_tf`
- Repo-specific notes: `docs/hetzner-production.md`

Normal production releases are automatic after the GitHub Actions Docker staging
gate. For a manual deployment, pass an immutable GHCR image:

```bash
FAMILY_DOMAIN=family.example.com \
FAMILY_HUB_IMAGE=ghcr.io/owner/repo/family-hub@sha256:... \
./scripts/deploy-vps.sh deploy <server-ip>
```

The host platform must be bootstrapped once from the infrastructure repository.
Each Family Hub release then updates only the `family-hub` Compose project and
its `family-hub.caddy` route. It does not recreate Caddy or touch another app.
The public container joins the external `vps-edge` network as `family-hub`; its
SQLite volume retains the explicit name `family-hub_family-hub-data`.

## Persistent Data

- SQLite database: `/app/data/family_hub.sqlite`
- Uploaded files: `/app/data/files`
- Docker volume: `family-hub-data`

Create a backup:

```bash
npm run backup:data
```

## Design Notes

This project intentionally favors a small self-hosted architecture over a larger
cloud stack. A single process, SQLite, and a Docker volume keep the deployment
easy to reason about while still covering real concerns: auth, demo isolation,
backups, persistent uploads, and repeatable deployment.
