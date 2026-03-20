<!-- PRESERVATION RULE: Never delete or replace content. Append or annotate only. -->
# SCRATCHPAD

## ACTIVE TASKS [2026-03-18]:
- [x] Initial Project Setup
- [x] Backend API refinement (SpacetimeDB)
- [x] Frontend UI Implementation (Vite/React)
- [x] WebRTC Signaling Mesh
- [x] User Profile & Session Management (Logout, Edit Name)
- [ ] Multi-peer testing
- [ ] Dark mode toggle
- [ ] Audio level visualization

---
5: - [x] Implement SpacetimeDB schema for video room management and signaling
6: - [x] Build basic Discord-like frontend using React and Vanilla CSS
7: - [x] Implement WebRTC signaling logic via SpacetimeDB
8: - [x] Add smooth animations and "pretty" glassmorphism styling

## RECENT ACTIONS [2026-03-18]:
6. Fixed `spacetime:generate` error (u64+autoInc+index).
7. Fully implemented WebRTC mesh signaling in `App.tsx`.
8. Overhauled UI with premium Discord-like aesthetics.
9. Added room and user management UI components.
10. Synchronized frontend with schema bindings.

## RECENT ACTIONS [2026-03-20]:
11. Create channel: replaced `prompt()` with glass modal; CHANGELOG **v0.2.1-Alpha**, SUMMARY status line.
12. Stream settings modal + media pipeline refactor in `App.tsx` (**v0.2.2-Alpha**).

## NEXT STEPS:
- [ ] Test multi-user video stream performance.
- [ ] Add screen share button.
- [ ] Add microphone level visualizer.
- [ ] Dark mode toggle (already supported by CSS variables).

## Blockers
None

## [AMENDED 2026-03-20]:
- **Issue:** App hung on "Connecting to SpacetimeDB..." screen
- **Root cause:** `useTable` (SDK) creates its own internal subscriptions, which only fire *after* the component mounts. Blocking mount with `usersLoading` created a chicken-and-egg hang where the subscription could never initialize.
- **Fix:** Removed the `usersLoading` gate from the connection guard; added a secondary "Loading profile" gate that only blocks if `connected && identity` but wait for the first user sync.
- **Side Fix:** Removed `subscribeToAllTables()` from `main.tsx`. SDK warns that mixing manual global subscriptions with `useTable` per-table subscriptions can cause corruption/hangs.

## [AMENDED 2026-03-20] — Name Uniqueness
- **Issue:** "Name already taken" error prevented users from re-entering as themselves after a logout/refresh.
- **Fix:** Removed `unique` constraint and server-side duplicate check. Usernames are now non-unique placeholders to allow easy re-entry for the current dev phase.

## BUG FIX CHECKPOINT [2026-03-20] — Schema Mismatch / DataView RangeError
- **Crash:** `RangeError: Offset is outside the bounds of the DataView` at `Object.roomId`
- **Root cause:** Stale rows in the live database didn't match the current schema binary layout (old column order/types). Binary deserializer ran off the end of the buffer reading `roomId`.
- **Fix:** `spacetime publish spaceratevideo-1 --clear-database -y --module-path ./spacetimedb` → wiped old rows, uploaded fresh schema.
- **Also:** Regenerated client bindings with `spacetime generate` to ensure perfect sync.

## BUG FIX CHECKPOINT [2026-03-20]
- **Crash:** `Cannot read properties of undefined (reading 'accessorName')` at App.tsx:20
- **Root cause:** `reducers.set_name / send_message / ...` were `undefined`. `__convertToAccessorMap` uses camelCase keys.
- **Fix:** Renamed all 7 `useReducer(reducers.snake_case)` calls → `useReducer(reducers.camelCase)`.
- **Secondary fixes:**
  - `leaveRoom({})` / `clearRtcSignals({})` → no-arg calls (schemas are empty `{}`)
  - Timestamp sort: `a.sent.toMillis()-b.sent.toMillis()` (BigInt) → `Number(a.sent.microsSinceUnixEpoch - b.sent.microsSinceUnixEpoch)`
  - RTC signal subscription: removed invalid `.where()` query builder; filter by identity in `onInsert` callback
  - `tables.rtcSignal` → `tables.rtc_signal` (QueryBuilder does NOT camelCase table names)

## Last 5 Actions
1. Git prep: `git init` on `main`, `.gitignore` (node_modules, dist, spacetimedb/dist, .env*, spacetime.local.json), `.env.example`, `.gitattributes`; initial commit `chore(repo): ...`.
2. Stream settings modal: webcam / screen share / quality presets; `syncStreamToPeers` + renegotiation; docs v0.2.2-Alpha.
3. Replaced native `prompt()` for new channels with themed modal in `App.tsx` (errors, loading, backdrop dismiss); documented in CHANGELOG/SUMMARY as v0.2.1-Alpha.
4. Fixed infinite "Connecting" hang in `App.tsx` and `main.tsx` by correcting subscription ready-states and component lifecycle.
5. Implemented User Profile UI with identity display and session management (Logout / Edit Name).

## [AMENDED 2026-03-20] — Create channel modal
- **Change:** Sidebar `+` opens `modal-overlay` + `modal-content glass` dialog; calls `createRoom({ name })` with try/catch for `SenderError` text (e.g. room already exists).

## [AMENDED 2026-03-20] — Stream settings
- **UI:** Header **Stream settings** when `currentRoomId` set; glass modal with toggles + quality `<select>`.
- **Media:** Mic always from `getUserMedia({ audio })`; video from `getDisplayMedia` if screen share else webcam preset; `lastGoodMediaRef` rollback on errors / denied picker.
- **WebRTC:** `replaceTrack` on existing senders; `addTrack` + new `offer` (initiator side only, same hex ordering as initial mesh) when video appears on audio-only PC.

[OLDER ACTIONS]:
8. Added error handling and loading feedback to the name input modals (rotated out of Last 5 on 2026-03-20).
6. Removed global name uniqueness check in both backend and frontend to improve dev experience (rotated out of Last 5 on 2026-03-20).
7. Optimized SpacetimeDB subscription flow using internal `useTable` mechanics (rotated out of Last 5 on 2026-03-20).
1. Initial directory check
2. Identified SpacetimeDB project structure
3. Read existing `index.ts` backend code
4. Created `DOCS/` directory
5. Initialized `SUMMARY.md` and `SCRATCHPAD.md`
