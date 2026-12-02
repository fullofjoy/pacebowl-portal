# AGENTS.md — PaceBowl (`pacebowl.com`)

Static pet nutrition & feeding calculator portal (`pacebowl-portal`).

## Verification & Deploy Rules
- **SEO/GEO/AEO Gate**: `node ~/.gemini/config/skills/seo-geo-aeo-standard/scripts/audit_seo_geo.cjs --dir . --site pacebowl.com --strict` (`0 FAIL`).
- **Deploy / Push**: Only `git push` or deploy after explicit user confirmation.

## Gotchas & Guardrails
- **404 Handling**: Keep `404.html` marked `noindex` so missing routes return a real `HTTP 404` without soft-404 index bloat.
- **P3 Observation Mode**: Keep changes minimal; only add targeted pages or FAQ/answer blocks backed by verified GSC striking-distance queries (positions 4–15).
