<!-- PRESERVATION RULE: Never delete or replace content. Append or annotate only. -->
# CHANGELOG

## [0.2.2-Alpha] - 2026-03-20

### Added
- **Stream settings modal** (header when in a channel): webcam toggle, screen share (display capture), webcam resolution presets (480p / 720p / 1080p), Apply/Cancel, themed toggles and errors.
- **Peer track sync**: changing source replaces `RTCRtpSender` tracks; adding video to an audio-only PC triggers a follow-up `offer` for mesh renegotiation.

### Changed
- Local preview shows **Microphone only** when video is off; label notes screen / no-camera state.

---

## [0.2.1-Alpha] - 2026-03-20

### Changed
- **Create channel UX**: Replaced the native browser `prompt()` with an in-app glass modal (loading state, server error display, backdrop dismiss, basic `role="dialog"` / `aria-*`).

---

## [0.2.0-Alpha] - 2026-03-20

### Added
- **User Profile UI**: Sidebar now features a user profile widget showing the display name and shortened identity hash.
- **Session Management**: Added "Logout" functionality that clears `localStorage` auth tokens and reloads the app.
- **Edit Name**: Users can now change their display name via a modal in the sidebar.
- **Error Feedback**: Name input forms now display server validation errors with user-friendly messages.

### Fixed
- **Infinite Connection Hang**: Fixed a critical bug where the "Connecting..." screen would never resolve due to `useTable` subscriptions not being able to mount.
- **Subscription Race Condition**: Removed redundant `subscribeToAllTables()` in favor of internal `useTable` management, preventing race conditions and data corruption.
- **BigInt Sort Bug**: Fixed a JS crash when sorting room messages by converting microsecond differences to Number.
- **Schema Accessor Bug**: Corrected reducer calls from snake_case to camelCase to match generated accessor maps.

### Changed
- **Name Uniqueness**: Temporarily removed the constraint for unique usernames to facilitate easier account re-entry for the current development phase.

---

## [0.1.0-Initial] - 2026-03-18
- Base functional prototype with WebRTC signaling via SpacetimeDB.
- Glassmorphism Discord-like UI themes.
