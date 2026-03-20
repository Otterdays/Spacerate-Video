<!-- PRESERVATION RULE: Never delete or replace content. Append or annotate only. -->
# My Thoughts

## [2026-03-20] — The 'useTable' Subscription Catch-22
I spent some time debugging the "Connecting..." hang. It turned out to be a classic chicken-and-egg problem:
- `useTable` (from `spacetimedb/react`) initializes its loading state to `false` and only turns to `true` (waiting for data) after it mounts and fires its internal `useEffect` to subscribe.
- However, if the main `App` component is gated by `usersLoading` at the top level, the `useTable` hook inside the gated section **never mounts**.
- Since it never mounts, the subscription never starts, and `usersLoading` stays `true` (ready/synced=false) forever.

**Decision:** I removed the top-level gate. Instead, I now wait only for `connected && identity`. I then show a secondary "Loading profile" gate AFTER the main components have had a chance to mount their hooks. This allows the subscriptions to fire and the app to proceed once the first batch of sync data arrives.

## [2026-03-20] — Username Uniqueness Trade-off
I originally implemented a unique constraint on the `name` column in the `user` table. This is technically correct, but caused a frustrating UX:
- If a user "logs out", their identity token is cleared.
- Upon re-entering, they have a *new* identity token.
- If they try to use their *old* username, the server blocks them because that name is "taken" by their previous identity.

**Solution:** I relaxed the uniqueness in both the backend schema and the frontend validation. For this development phase, usernames are purely display-only placeholders. Proper account recovery (claiming a name via password/OAuth) would be the next step once we move beyond anonymous protoyping.

## [2026-03-20] — Reducer Accessors
I also noticed that the `spacetimedb-sdk` generated `module_bindings` convert reducer names from `snake_case` (backend) to `camelCase` (frontend) via an accessor map. This caused crashes until I renamed all calls in `App.tsx`.
- Correct: `useReducer(reducers.setName)`
- Incorrect: `useReducer(reducers.set_name)`
- Note: Tables like `rtc_signal` remain `snake_case` in the query builder.
