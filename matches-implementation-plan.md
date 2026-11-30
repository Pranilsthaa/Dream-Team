# Fantasy and Matches tabs

Checkpoint 1 is implemented and verified against local PostgreSQL. Checkpoints 2 through 4 are implemented. Pause for review after each checkpoint.

## Starting point before checkpoint 1

The dashboard has Home, Squad, Matches and Leagues tabs. Home and Squad show sample fantasy data and depend on the user's managed leagues. Leagues contains organizer tools. Matches calls `GET /api/matches`, which selects fixtures whose tournament ID is null. The management tournament picker uses staff-authorized endpoints. An ordinary spectator can already read a published schedule by tournament ID but has no list from which to choose one.

| Capability | Backend today | Planned work |
| --- | --- | --- |
| Discover tournaments | League tournament lists require staff access | Add a public directory containing only tournaments with a published schedule. |
| Read a tournament schedule | `GET /api/tournaments/:tournamentId/schedule?page=1` returns ordered fixtures, team labels, status, venue, timezone and scorecard availability in pages of 16 | Reuse the endpoint. Add an optional status filter so Live can find fixtures beyond the first page. |
| Read a cricket scorecard | `GET /api/tournaments/:tournamentId/fixtures/:fixtureId/scorecard` returns innings, players and official result information. An in-progress correction keeps the published snapshot visible. | Connect a spectator screen using the public client. Include team IDs, names and codes in the response for direct links and cold starts. |

## Checkpoint 1 — Backend reads for spectators (implemented)

- Add `GET /api/tournaments?page=1`. Use the schedule service's publication criterion, `schedulePublishedAt IS NOT NULL`. Return only picker fields such as tournament ID, name, league display name, season and timezone. Use the existing page envelope, 16 rows, and a deterministic order, newest publication first with ID as the tie-breaker.
- Apply the optional schedule filter before the page limit. All includes cancellations, Upcoming includes locked fixtures, and Live and Completed match their respective statuses. Preserve the existing chronological order and the unfiltered response for existing callers.
- Extend the public scorecard's fixture metadata and document its spectator response in Swagger. Keep version and correction controls staff-only. These reads use existing tables.
- **Review when** a spectator can discover a published tournament without managing a league, a draft schedule stays hidden, the Live filter finds a fixture beyond the first unfiltered page, and a scorecard opened by its two IDs identifies both teams.

## Checkpoint 2 — Two tabs and one tournament selection

- Show **Fantasy** and **Matches** in the bottom bar. Fold the Home summary and Squad preview into Fantasy, with a **My squad** action. Keep sample points and captain selections clearly labeled as previews. Make **My leagues** a secondary destination and preserve access to the existing league creation and management tools.
- Keep `/home` as the Fantasy entry point so login and workspace redirects keep working. Make existing `/squad` and `/leagues` links open their corresponding destinations without adding bottom tabs.
- Put a shared tournament picker on Fantasy and Matches using the public directory, the shared bottom sheet and Zustand. Keep spectator selection independent of the tournament a scorer is managing. Default to the first published tournament for a new session. Keep the selection when switching tabs. If no schedules are published, show an empty state.
- **Review when** a signed-in user with no managed leagues can select a tournament and switch tabs without losing it. Existing management navigation and direct links still work.

## Checkpoint 3 — Tournament schedule

- Replace the legacy Matches feed with an Axios and TanStack Query infinite query through the public client. Include tournament ID and status filter in the query key. Changing either starts at page one. Request further 16-row pages on demand.
- Group fixtures by date in the tournament timezone. Show teams, start time, venue and match status. Keep the current All, Live, Upcoming and Completed filters. Display loading, retry and empty states for the selected tournament and filter.
- Refresh when returning to Matches and support pull-to-refresh. Fetch scorecard detail only after a tap. If a schedule becomes unavailable, let the user choose another tournament.
- **Review when** switching tournaments never displays the other tournament's fixtures, a later-page live match is discoverable, and cancelled fixtures are clearly labeled.

## Checkpoint 4 — Spectator scorecard

- Tapping a live fixture opens a read-only route keyed by tournament ID and fixture ID. If the scorer has yet to set up the card, show “Waiting for the scorecard” and recheck while the screen is visible. If lineups exist but play has yet to begin, show “Awaiting first ball.” Completed fixtures with scorecards open the official result.
- Show the teams, runs, wickets, overs, batting and bowling figures, and recent deliveries. Reuse cricket types and formatting from management. Use the public response and keep the scoring editor in Match Manager.
- Start with a 10-second refresh interval while the live card is focused and the app is foregrounded. Stop polling after completion or on navigation away. Refresh on focus to pick up an official correction. Keep the last successful score visible on a transient connection error. Back returns to the selected schedule and filter.
- **Review when** a spectator sees a delivery recorded by a scorer, sees the official result after publication, and can reopen the same fixture from a direct link. Verify the waiting, offline and corrected-result states and that spectator navigation issues only reads.

Fantasy entries, persisted squads, transfers, captain scoring and group leaderboards are covered in the backend repository's [Fantasy system design](../b/docs/fantasy-system-design.md).
