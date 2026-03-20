<!-- PRESERVATION RULE: Never delete or replace content. Append or annotate only. -->
# ARCHITECTURE

## System Overview
SpacerateVideo is a real-time video streaming app.

### Components
- **SpacetimeDB Backend (TS)**: Manages state for users, rooms, and WebRTC signaling.
- **React Frontend**: Handles local camera capture and peer connections.

### Signaling Flow
1. User **Alice** joins room "Lobby".
2. **Bob** joins room "Lobby".
3. **Alice** sends an `OFFER` to **Bob** via `rtc_signal` table.
4. **Bob** receives the `OFFER` and sends an `ANSWER` back to **Alice**.
5. **Alice** and **Bob** exchange `ICE` candidates.
6. P2P video stream established.

### Mermaid Diagram
```mermaid
graph TD
    A[Alice's Browser] <-->|Signaling| B[SpacetimeDB Server]
    C[Bob's Browser] <-->|Signaling| B
    A <-->|WebRTC P2P| C
```
