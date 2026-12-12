# Fantasy frontend implementation

All five original checkpoints have implementations. This guide maps them to the current fixture-based workflow and lists checks for future changes. The checks below are review scenarios, not a record of tests run. See the [API guide](fantasy-wiring.md) for payloads, polling and cache invalidation.

## 1. API and state

[The fantasy feature](src/features/fantasy) contains typed Axios operations, TanStack Query hooks and keys, decimal formatting, squad calculations, lineup changes and pending invite state. All fantasy reads use the signed-in account and tournament. Organizer setup also needs a league ID. The public tournament and schedule reads live in [leagues](src/features/leagues).

**Check** that switching accounts or tournaments never shows the previous entry. Verify pagination with more than 16 players and change the team, role and search filters.

## 2. Match Centre setup

Owners and admins open [Fantasy setup](src/screens/management/fantasy/fantasy-setup-screen.tsx) from Match Centre. Scorers have read access.

1. Register teams and players, publish the schedule and ensure at least one fixture is upcoming and unstarted.
2. Set squad and starter counts, budget and team caps if needed, transfer allowance, captain multiplier, role limits and cricket scoring weights.
3. Open [Player pool](src/screens/management/fantasy/fantasy-player-pool-screen.tsx) to edit eligibility and prices. Budgeted tournaments require prices for active players.
4. Publish fantasy to open entries. Rules and prices freeze. Eligibility remains editable.
5. Review scoring runs and drain queued work when needed. The server calculates fantasy points from official results.

**Check** publication with missing prices, an insufficient pool and an unpublished schedule. Confirm that launch freezes prices and rules and that a scorer cannot publish or drain the queue.

## 3. Squad, lineup and transfers

| Route | Implementation |
| --- | --- |
| `/squad` | [Squad editor](src/screens/fantasy/squad/squad-screen.tsx) for entry name, player selection, starters, bench, captaincy and constraints |
| `/pick-team` | [Pick Team](src/screens/fantasy/lineup/pick-team-screen.tsx) for the next editable fixture. Leadership follows the starting slot during substitutions. |
| `/transfers` | The same squad editor in transfer mode, with replacement search and a review of proposed changes |
| `/match-points` | [Match lineup](src/screens/fantasy/lineup/match-lineup.tsx) for the selected fixture and its recorded points |

The tournament has one versioned squad. The overview’s `editableFixture` determines the save target. Scheduled time is informational. Starting a fixture locks its lineup. A new entrant may have no lineup for a previous fixture. Match Centre has no fantasy round editor or manual fixture assignment step.

[Draft review](src/features/fantasy/squad-draft.ts) checks squad composition and spending. Keep the original version and submit the full pick list. Preserve the same payload and request ID for an uncertain transfer retry. A conflict refreshes the entry and overview for explicit review.

**Check** that initial selection, changes of captain and bench swaps spend zero transfers. One outside replacement spends one transfer, even after a retry. Start a match while the editor is open and check that stale changes cannot overwrite the next lineup.

## 4. Fantasy Home, points and standings

[Home](src/screens/fantasy/home/home-screen.tsx) uses the shared spectator tournament. It displays rank, total points, latest match points, the next editable fixture and published scoring rules. Unopened fantasy still allows access to Matches. Rank opens `/fantasy-general-standings`. Points open `/match-points` with an optional match ID.

The lineup joins player points to the saved squad using tournament registration IDs. Overall and private standings retain server ranks, including ties, and show the user’s standing separately. Fantasy polling uses a 75-second interval where enabled.

**Check** a fixture beyond the first schedule page, a late entry, pending recalculation, shared ranks and the transition from pending to final points.

## 5. Private leagues and admission

[Private leagues](src/screens/fantasy/groups) use the tournament’s existing entry and points. The creator can share or copy a new invitation, set expiry, use limits and an optional email restriction, and revoke invitations. Organizer leagues are managed separately through `/leagues`.

The public `/fantasy-invite` route accepts a code or deep link. [Pending invite state](src/features/fantasy/pending-invite.ts) survives sign-in in memory. A structured `FANTASY_SQUAD_REQUIRED` response directs the user to the correct tournament’s squad editor. The first save resumes redemption. Success opens `/fantasy-group`.

**Check** signed-out admission, an account change, missing squad, repeat redemption, revoked and expired links, email restrictions and full invitations. Joining a private league grants no organizer permissions.
