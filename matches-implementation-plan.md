# Matches and scoring

The spectator workflow and staff scoring tools are implemented. This guide covers their separate data sources and how to review them. See [fantasy frontend](fantasy-frontend-setup.md) for the participant lineup and points workflow.

## 1. Public tournament selection

The signed-in dashboard has Fantasy (`/home`) and Matches (`/matches`) tabs. Both use the [tournament picker](src/screens/shared/tournament-picker.tsx) and [Zustand selection](src/features/leagues/spectator-selection.ts). The selection is independent of the league and tournament open in Match Centre.

[Directory reads](src/features/leagues/spectator.ts) call `GET /api/tournaments?page=1` through `publicApiClient`. Only published schedules appear, newest publication first. Each page contains up to 16 tournaments. First-time users choose a tournament even when there is only one option. The [device preference](src/features/leagues/spectator-storage.ts) stores the ID per account in MMKV. Older native builds without Nitro use SecureStore. On sign-in, both tabs restore the choice and check additional directory pages as needed. A completed directory read that no longer contains the saved ID clears it and shows the chooser. Network errors leave the saved ID intact. Logout resets in-memory state and preserves the preference for the next sign-in. Fantasy can still be closed for a published schedule.

## 2. Schedule and results

[Matches](src/screens/matches/matches-screen.tsx) reads `GET /api/tournaments/:tournamentId/schedule` through [usePublicSchedule](src/features/leagues/schedule.ts). The cache key includes tournament, filter and order. Matches requests its first page when the tab gains focus. It reuses cached pages, refreshes stale data on focus and loads additional pages on demand. The server filters before pagination.

| Filter | Contents | Order |
| --- | --- | --- |
| All | Every status, including cancellations | Newest first |
| Live | Live fixtures | Newest first |
| Upcoming | Upcoming and locked fixtures | Earliest first |
| Results | Completed fixtures (`status=completed`) | Newest first |

The screen groups fixtures by date and formats start times in the tournament timezone. Pull down to refresh. Switching tournaments or opening the schedule from Fantasy resets the filter to All. Returning from a scorecard keeps the filter. Official results can include innings scores and a winning margin in runs or wickets. Live cards open even before a scorecard exists. Completed or official-result cards open when `hasScorecard` is true.

## 3. Read-only scorecard

The [scorecard screen](src/screens/matches/match-scorecard-screen.tsx) validates the tournament and fixture UUIDs in `/match-scorecard?tournamentId=<uuid>&fixtureId=<uuid>`. It fetches `GET /api/tournaments/:tournamentId/fixtures/:fixtureId/scorecard` only when opened. The app route requires sign-in even though the API read is public.

- A 404 with “Scorecard has not been set up” produces “Waiting for the scorecard.” Other errors offer retry.
- A card without innings or an official result shows “Awaiting first ball.”
- The focused query polls every 10 seconds while waiting or live. It stops on completion or loss of focus. Pull to refresh or reopen to retrieve later official corrections.
- A failed refresh can show an error alongside cached figures. [ScorecardDetails](src/screens/shared/scorecard-details.tsx) renders the innings for both spectator and staff screens.

## 4. Staff scoring and publication

Match Centre uses authenticated, account-scoped staff schedules. Owners and admins manage rosters, fixtures and fantasy configuration. Staff open [Live scoring](src/screens/management/scoring/live-scoring-screen.tsx) at `/score-match`. The [staff API](src/features/leagues/scoring.ts) uses the following base path.

```text
/api/leagues/:leagueId/tournaments/:tournamentId/schedule/fixtures/:fixtureId/scorecard
```

Online writes include the scorecard version. The editor serializes innings, batter, bowler, delivery and undo actions. Review the refreshed state after a conflict. Once the second innings closes, the owner or an admin can publish the official result online. Publication uses the confirmed version. A scorer cannot publish.

## 5. Offline scoring

1. Load and review an editable online scorecard. Select **Offline** while local storage is available. The app saves a base scorecard and queue in [MMKV](src/features/leagues/offline-scoring-storage.ts), keyed by user ID and staff scorecard path.
2. Record actions on the same device. [Local replay](src/features/leagues/offline-scorecard.ts) computes the displayed score. Offline undo removes the last queued action. Spectators see server data only.
3. Reconnect and choose **Sync offline actions**. [Synchronization](src/features/leagues/sync-offline-scoring.ts) sends up to 750 actions per `POST /actions/bulk` with the base version and `allowReplay: true`. It saves the batch size before sending and advances the local base only after confirming the returned version.
4. If the response is uncertain, retry sync to confirm the pending batch before recording more actions. A 409 keeps remaining actions on the device. There is no automatic merge. **Discard offline draft** deletes local work after confirmation and reloads the online card. It cannot reverse already accepted batches.
5. Sync leaves the editor in offline mode. With the queue empty, select **Online** to reload the server card before publication.

## Review scenarios

- Switch tabs and tournaments, then verify Live finds a fixture beyond the first unfiltered page. Check date boundaries and cancellations.
- Open a live fixture before setup, record a delivery as staff and verify the spectator view refreshes without issuing writes.
- Reopen a local draft, undo a queued action, interrupt a sync and retry. Check for duplicate deliveries and verify a competing staff edit leaves unsynced actions intact.
- Publish as an owner or admin and compare the scorecard, result margin, standings and fantasy points after scoring completes.
