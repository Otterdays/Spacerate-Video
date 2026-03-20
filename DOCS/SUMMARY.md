<!-- PRESERVATION RULE: Never delete or replace content. Append or annotate only. -->
# SUMMARY
SpacerateVideo: A Discord-inspired video streaming/calling application built on SpacetimeDB.

## STATUS [2026-03-20]: v0.2.2-Alpha — Stream settings
- **Stream settings** modal (in-call header): webcam on/off, screen share via `getDisplayMedia`, webcam quality (480p / 720p / 1080p). Stopping share in the browser clears screen-share mode in-app (`track` `ended`).

## STATUS [2026-03-20]: v0.2.1-Alpha — Create channel modal
- **New channel** flow uses the same glass modal pattern as onboarding / profile edit instead of `window.prompt()`, including async feedback and duplicate-room errors from `create_room`.

## Quick Links
- [SCRATCHPAD](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/DOCS/SCRATCHPAD.md)
- [SBOM](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/DOCS/SBOM.md)
- [ARCHITECTURE](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/DOCS/ARCHITECTURE.md)
- [STYLE_GUIDE](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/DOCS/STYLE_GUIDE.md)

## Status
- Core: Spacetime-Vite-React (initialized)
- UI: Vanilla CSS, glassmorphism (planned)
- Backend: SpacetimeDB (TypeScript)

---
---
## STATUS [2026-03-20]: v0.2.0-Alpha — Profile & Session Persistence
- Implemented **User Profile & Session Management**: Users can now log out, edit their display names, and see their unique identities.
- Fixed **Critical Subscription Hang**: Resolved the infinite loading screen by correctly managing the `useTable` subscription lifecycle.
- Removed **Name Uniqueness Check**: Simplified dev workflow by allowing non-unique placeholder names, facilitating easy re-entry after identity resets.
- Optimized **WebRTC Signaling**: Refined signaling flow to better handle asynchronous state updates.

## STATUS [2026-03-18]: Functional Prototype Achieved
- Resolved schema extraction issues by switching to `u64` primary keys with `autoInc` and `index`.
- Implemented Discord-like glassmorphism frontend in `App.tsx` and `App.css`.
- Synchronized WebRTC signaling via SpacetimeDB `rtc_signal` table.
- Multi-user mesh networking logic fully operational.

### Core Links
- [Backend Source](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/spacetimedb/src/index.ts)
- [Frontend Source](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/src/App.tsx)
- [Schema Bindings](file:///c:/Users/motor/Desktop/SpacerateVideo/spacerate-video/src/module_bindings/index.ts)
