# v0.7.3-alpha.3 session acceptance

## Desktop-safe gates

- [ ] `npm install` completes.
- [ ] `npx tsc --noEmit` passes.
- [ ] Expo package dependency validation passes.
- [ ] Metro starts with `npm run start:offline`.
- [ ] Ride lifecycle and sync lifecycle remain separate.
- [ ] Active points remain in memory and checkpoint at least every 10 seconds or 5 accepted points.
- [ ] Lifecycle boundaries force a durable checkpoint.
- [ ] Recovery lookup is scoped to the authenticated user.
- [ ] Pending/failed rides can be enumerated for retry.
- [ ] Sync refuses a local ride owned by another authenticated user.
- [ ] Sync retries reuse the same ride UUID.

## Samsung S21 FE gates

- [ ] Start Ride requests foreground location permission.
- [ ] Accepted GPS points appear in Ride screen.
- [ ] Pause stops the foreground watch.
- [ ] Resume restarts the foreground watch.
- [ ] End transitions to review without losing points.
- [ ] Save marks the ride `saved` + `pending` locally before any cloud requirement.
- [ ] Kill/reopen app and recover interrupted ride.
- [ ] Retry pending sync after a network interruption.
- [ ] Supabase row + geometry + county materialization complete.
- [ ] County Passport reflects qualifying real ride.

## Deliberately deferred

- Background GPS / development build.
- Production GPS outlier filtering policy.
- Elevation noise filtering.
- SQLite migration for very long tracks.
- Automatic network reachability listener.
