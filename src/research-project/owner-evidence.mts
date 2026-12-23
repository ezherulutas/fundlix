import { createTaskTime } from '../runtime/temporal.mts';
import type { FrozenTask } from './contracts.mts';

// A clock is context, not a market-data/connector permission. Only new direct owner
// admissions call this. The queued task, not a worker's wall clock, owns retries.
export function freezeOwnerClock(
  prior: Pick<FrozenTask, 'taskTime'> | undefined,
  zone = process.env.FUNDLIX_OWNER_TIME_ZONE || process.env.TZ || 'UTC',
  anchorInstant?: string
) {
  if (prior) return prior.taskTime ? { taskTime: prior.taskTime } : {};
  return { taskTime: createTaskTime({ timeZone: zone, anchorInstant }) };
}

export function ownerEvidenceGuidance(definition: Pick<FrozenTask, 'config' | 'ownerData'>) {
  const c = definition.config.ownerConnectivity;
  return (
    '\nUse the trusted task-local date for relative dates. Never ask the owner to supply today’s date. Honor an explicit requested date; a calendar date does not prove a trading session, an intraday quote, or the latest close.' +
    (definition.ownerData
      ? ' A catalog listing or description is metadata, not an observation. Query a matching model-readable source for the requested instrument, metric and date. Do not query an unrelated series or an owner-only source. Label any supported proxy, its observed date and basis; it is not the index, the market or its breadth.'
      : '') +
    (c?.web && c.search === 'exa-public-preview'
      ? ' When a public factual request lacks a matching observation, try an authorized free public search and read a relevant original once within the existing limits before answering. Use only public keywords; never send private holdings, account details, documents or conversation history. Honor an offline-only request. Search snippets and links are not observations.'
      : c?.web
        ? ' For a public evidence gap, read a known authorized public original if available; do not invent a URL or perform unauthorized search.'
        : '') +
    ' Do not add a paid provider or use a failed free search as permission for a paid fallback. Without a verified observation or original, name the missing evidence and distinguish the last supported close from an unavailable live value. Never fabricate a quote or claim a search or read that did not occur.'
  );
}
