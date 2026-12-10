# v0.7.3-alpha.2 foundation acceptance

## Verified without physical phone

- Supabase project is ACTIVE_HEALTHY.
- Live schema contract re-checked on 2026-09-17.
- `ride_counties.distance_km` matches the live schema.
- `set_ride_geometry` RPC signature matches the live schema.
- Ride lifecycle and cloud sync state are modeled separately.
- Ride UUID is created before network sync so retries target the same database row.
- Local ride checkpoint storage is independent from cloud success.
- Geometry upload is isolated behind the ride sync service.
- County Passport is read from `county_passport_api`, not written by the client.
- Foreground GPS is isolated behind a location service.

## Must be validated on the Samsung S21 FE

- Expo runtime launch.
- Auth sign-in/sign-up/session persistence.
- Foreground permission prompt.
- GPS accuracy and sampling behavior.
- App lock/background behavior.
- Interrupted ride recovery.
- Offline save and retry.
- Real ride row upload.
- `set_ride_geometry` execution under authenticated RLS.
- County materialization and Passport qualification.

## Production gaps intentionally not solved in alpha.2

- Background location service/development build.
- Long-track storage migration from AsyncStorage to SQLite if field testing shows it is required.
- GPS outlier filtering and distance calculation policy.
- Battery optimization measurements.
- Full navigation shell and feature screens.
