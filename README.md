# OplanUlap

Your next step into the cloud. A static dashboard of fresh junior and entry-level cloud engineering jobs
in the Philippines (and remote roles open to it), refreshed three times a day by GitHub Actions.

Live: https://jervilangelo.github.io/oplanulap/

## How it works

`.github/workflows/sync-deploy.yml` runs at 06:07, 12:07 and 18:07 Manila time (and on demand):
Python aggregator (`aggregator/`) → `public/data/jobs.json` + `metadata.json` → Vite build → GitHub Pages.
All search criteria, scoring weights, sources and company boards live in `aggregator/config.yaml`.

Sources (no keys): amazon.jobs, Greenhouse, Lever, Ashby, SmartRecruiters company boards, Jobicy, Remotive.
Optional: JSearch (Google for Jobs). Add a `JSEARCH_API_KEY` repository secret (RapidAPI) to enable it.

## Local development

```bash
pip install -r aggregator/requirements.txt
python -m aggregator          # refresh public/data/*.json
npm ci
npm run dev                   # http://localhost:5173/oplanulap/
```

## Deployment

Settings → Pages → Source: **GitHub Actions**. Then run the workflow from the Actions tab.
Saved jobs and application tracking stay in the browser's localStorage.
