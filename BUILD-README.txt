Cycle Bud 0.8.0 • Combined Home and ride recovery preview source (source, not an APK)
Extract into a fresh short folder, e.g. C:\CB\CycleBud-Home-MVP. Do not overlay your working repository.
Use Windows CMD, Git for Windows, Node.js and npm. From the extracted folder run BUILD-PREVIEW.cmd.
If not signed into EAS locally, first run: npx --yes eas-cli@27.10.0 login
Use your existing Cycle Bud account, project and signing credentials. No new keystore is needed.
The script creates a local source checkpoint, verifies source and preview configuration, and requests a single internally distributed Android APK. EAS supplies the build link and the install link when the build finishes. Do not rerun for a slow or queued build; open the existing job instead.
Use the existing cyclebud-mobile project's EAS preview environment for EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and EXPO_PUBLIC_MAPBOX_TOKEN (public pk. token). Values are not in this ZIP. The checker verifies their shape, not service access.
This source includes the December 2 sync retry fix, component positions and gap-focused recording shares. See docs/parts-and-gap-share.md for the required preview migration. Destination setup remains separate. The included migrations are incremental; never reset the database with this package.

Home now includes the ride cockpit, interactive week, county ranking, recent ride grid, backup and conditional maintenance. No new database migration or recording-engine change is required for Home. Events stay hidden until Cycle Bud can confirm saved or joined events. Android uses its available fonts; the three brand font assets are not bundled.

Combined preview: Home tiles use the full recorded route geometry, simplified while preserving gaps. Includes interactive map controls, queued ride-screen refresh, the 128 MB Android app database limit and confirmed discard for an active ride reporting SQLITE_FULL. The discard path can still fail if native storage cannot commit the stop. There is no automatic cleanup of old rides.
