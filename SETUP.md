# HTTPS World Map — Proof of Presence

## Deployment
1. Repository Settings → Pages → Deploy from a branch → main → / (root) → Save.
2. Create a separate Supabase project (do not use the Hail Mary database). Run database.sql in the SQL Editor. The SQL is intended for a new project and has not yet been executed.
3. In index.html, set config.url to the project API URL and config.key to its publishable key. Never use a service role or secret key.
4. Visit the GitHub Pages URL. The map should load and show zero approved sightings.
5. For a controlled test only, enable the commented column-specific insert grant in database.sql by running that GRANT separately, and set config.submissionsEnabled to true. Submit one sighting after agreeing to approximate public location sharing. Verify it stays hidden until approved. Approve using Supabase Table Editor. Refresh the map. Revoke the insert grant and disable submissions after testing.
6. Before a public launch, replace direct client writes with a server-side CAPTCHA-verified and rate-limited endpoint. Do not expose a service role key to the browser. Public submissions are deliberately disabled by default.

## Existing stickers
Link from https://httpsmarket.com to the Pages URL. Once a custom domain is configured, use https://map.httpsmarket.com/ instead. Future QR links can use ?id=HTTPS-00001. Sticker IDs are user-reported, not proof of authenticity or ownership.

## Privacy and moderation
No wallet or account required for the prototype. Location is opt-in, rounded to two decimal places before transmission, and shown only when approved. Do not accept home addresses, personal details, unauthorized placements, or unsafe locations. The map counts approved entries and distinct reported place labels, not independently verified cities/countries. Multiple stickers with the same ID at the same rounded location are treated as duplicates. GPS and IDs can be spoofed. The prototype does not include photo upload, leaderboard, country geocoding, repeat scan counts, or automated verification.

## Map
Leaflet 1.9.4 with OpenStreetMap tiles, attribution included. Review https://operations.osmfoundation.org/policies/tiles/ before scaling and use an appropriate tile provider for larger traffic.
