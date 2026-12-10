# v0.7.3 alpha.4 acceptance — remote verification

Desktop-safe gates:

- [ ] npm install completes
- [ ] `npx tsc --noEmit` returns no errors
- [ ] Expo dependency checks pass (remote schema check may remain blocked by Expo API connectivity)
- [ ] Metro starts offline with no bundling/config errors

Physical-device gates (when S21 FE arrives):

1. Record at least two valid GPS points and complete a ride.
2. Save locally first. UI must show `SAVED` and `PENDING`.
3. Tap Sync Ride Now with network available.
4. UI must reach `SYNCED` without deleting the local ride.
5. Backend verification must confirm the remote ride exists and belongs to the signed-in user.
6. Backend verification must confirm geometry is present with >=2 geometry points.
7. County coverage should list the PostGIS-materialized county rows when geometry intersects a promoted county boundary.
8. Returning Home must show the ride in Recent local rides.
9. Re-running backend verification must be read-only and must not duplicate the ride.
10. Retrying a partially completed sync with the same UUID must remain idempotent.

No synthetic production ride should be inserted to satisfy these gates.
