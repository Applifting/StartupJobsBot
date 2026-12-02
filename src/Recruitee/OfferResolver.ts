import { CandidateMatcher, Matchable } from './CandidateMatcher';
import { IRecruiteeClient } from './IRecruiteeClient';
import { DEAD_OFFER_STATUSES, RecruiteeOffer } from './RecruiteeOffer';
import { suggestOffers } from './OfferSuggester';

// A near-match is accepted only when it is this similar and this far ahead of the runner-up.
// Scores come from OfferSuggester: share of common words, plus 0.3 when one name contains the other.
const SIMILAR_MIN_SCORE = 0.9;
const SIMILAR_MIN_LEAD = 0.25;

export interface OfferResolution {
  offerId: number;
  /**
   * match       - matched an active offer by id, title, tag or slug
   * explicit-id - the internal position name is the id of an offer that is not in the active list (e.g. a talent pool or a draft job)
   * fallback    - nothing matched, the configured fallback offer is used
   */
  via: 'match' | 'explicit-id' | 'fallback';
  /**
   * How a 'match' was made: exact text or id; text equal after ignoring emoji, punctuation, spacing and diacritics;
   * or the single offer with a clearly similar name. A 'similar' match is a guess and is shown as one.
   */
  how?: 'exact' | 'normalized' | 'similar';
  // Title of the offer, when known
  title?: string;
  // True when the link is the Recruitee offer id written in the internal position name, i.e. it survives renaming
  byId?: boolean;
}

/**
 * Decides which Recruitee offer a candidate belongs to. Shared by the webhook and by the reconciler,
 * so both always put a candidate in the same place.
 */
export class OfferResolver {
  private matcher = new CandidateMatcher();

  constructor(private recruitee: IRecruiteeClient, private fallbackOfferId?: number, private matchSimilar = true) {}

  public async resolve(
    candidate: Matchable,
    activeOffers?: RecruiteeOffer[]
  ): Promise<OfferResolution | undefined> {
    const offers = activeOffers ?? (await this.recruitee.getOffers());
    const matched = this.matcher.matchCandidate(candidate, offers);
    const explicitId = CandidateMatcher.explicitOfferId(candidate);
    if (matched) {
      return {
        offerId: matched.offerId,
        via: 'match',
        how: matched.how,
        title: offers.find((o) => o.id === matched.offerId)?.title,
        byId: matched.offerId === explicitId,
      };
    }

    if (explicitId) {
      const offer = await this.recruitee.getOfferById(explicitId);
      if (offer && !(offer.status && DEAD_OFFER_STATUSES.includes(offer.status))) {
        return { offerId: offer.id, via: 'explicit-id', title: offer.title, byId: true };
      }
    }

    const similar = this.matchSimilar ? OfferResolver.clearlySimilar(candidate, offers) : undefined;
    if (similar) {
      return { offerId: similar.id, via: 'match', how: 'similar', title: similar.title, byId: false };
    }

    if (this.fallbackOfferId) {
      return { offerId: this.fallbackOfferId, via: 'fallback' };
    }
    return undefined;
  }

  /** The one active offer whose name is nearly the candidate's position, or undefined when there is no clear winner. */
  private static clearlySimilar(candidate: Matchable, offers: RecruiteeOffer[]): { id: number; title: string } | undefined {
    const [best, runnerUp] = suggestOffers([candidate.position, ...(candidate.positionAliases || []), candidate.internalPositionName], offers, 2);
    if (!best || best.score < SIMILAR_MIN_SCORE) {
      return undefined;
    }
    if (runnerUp && best.score - runnerUp.score < SIMILAR_MIN_LEAD) {
      return undefined;
    }
    return best;
  }
}
