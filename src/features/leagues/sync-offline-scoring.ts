import { replayOfflineScoring } from "./offline-scorecard";
import type { OfflineScoringDraft } from "./offline-scoring-storage";
import { recordScoringBatch } from "./scoring";

const batchLimit = 750;

export async function syncOfflineScoring(
  path: string,
  draft: OfflineScoringDraft,
  save: (draft: OfflineScoringDraft) => void,
) {
  let remaining = draft;
  while (remaining.actions.length) {
    const count =
      remaining.pendingCount || Math.min(remaining.actions.length, batchLimit);
    const batch = remaining.actions.slice(0, count);
    const base = replayOfflineScoring(remaining.base, batch);

    // Save the exact batch boundary before sending so a lost response can be retried.
    save({ ...remaining, pendingCount: count });
    const version = await recordScoringBatch(
      path,
      remaining.base.version,
      batch,
      true,
    );
    if (version !== base.version)
      throw new Error("Could not confirm the scoring batch.");

    remaining = {
      base,
      actions: remaining.actions.slice(count),
      pendingCount: 0,
    };
    save(remaining);
  }
  return remaining.base.version;
}
