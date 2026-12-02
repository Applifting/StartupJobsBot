import { ACTIVE_OFFER_STATUSES, RecruiteeOffer } from './RecruiteeOffer';
import { CandidateData } from '../Candidate/CandidateData';

export type Matchable = Pick<CandidateData, 'position' | 'internalPositionName' | 'positionAliases'>;

export class CandidateMatcher {
  /**
   * The Recruitee offer id written directly into the StartupJobs internal position name, if there is one.
   * This is the only mapping that survives renaming of offers on either side.
   */
  public static explicitOfferId(candidate: Matchable): number | undefined {
    const value = (candidate.internalPositionName || '').trim();
    return /^\d+$/.test(value) ? Number(value) : undefined;
  }

  /**
   * Text reduced to what a person would call "the same name": no emoji, punctuation, diacritics or case,
   * single spaces. "🤖 Software Engineer (AI-native)" and "🤖Software Engineer (AI-native)" and the slug
   * "software-engineer-ai-native" all become "software engineer ai native".
   */
  public static normalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  public matchCandidateToOfferId(candidate: Matchable, offers: RecruiteeOffer[]): number | undefined {
    return this.matchCandidate(candidate, offers)?.offerId;
  }

  /**
   * Internal position name first, then the title(s). Each is tried exactly (id, title, tag, slug; case-insensitive).
   * Only when nothing matches exactly are cosmetic differences ignored, and then the match must be unambiguous:
   * if two active offers look the same after normalization, nothing is matched.
   */
  public matchCandidate(candidate: Matchable, offers: RecruiteeOffer[]): { offerId: number; how: 'exact' | 'normalized' } | undefined {
    const texts = [candidate.internalPositionName, candidate.position, ...(candidate.positionAliases || [])].filter(
      (text): text is string => typeof text === 'string' && text.trim() !== ''
    );
    for (const text of texts) {
      const exact = this.matchCandidatePropertyToOffer(text.toLocaleLowerCase().trim(), offers);
      if (exact) {
        return { offerId: exact, how: 'exact' };
      }
    }
    for (const text of texts) {
      const normalized = this.matchNormalized(text, offers);
      if (normalized) {
        return { offerId: normalized, how: 'normalized' };
      }
    }
    return undefined;
  }

  private matchNormalized(text: string, offers: RecruiteeOffer[]): number | undefined {
    const wanted = CandidateMatcher.normalize(text);
    if (wanted === '') {
      return undefined;
    }
    const matching = offers.filter((offer) => {
      if (offer.status && !ACTIVE_OFFER_STATUSES.includes(offer.status)) {
        return false;
      }
      return [offer.title, offer.slug, ...(offer.offer_tags || [])].some((value) => value && CandidateMatcher.normalize(value) === wanted);
    });
    return matching.length === 1 ? matching[0].id : undefined;
  }

  private matchCandidatePropertyToOffer(property: string, offers: RecruiteeOffer[]): number | undefined {
    const numericId = /^\d+$/.test(property) ? Number(property) : undefined;
    for (const offer of offers) {
      // Offers without a status (older callers, tests) are treated as active
      if (offer.status && !ACTIVE_OFFER_STATUSES.includes(offer.status)) {
        continue;
      }
      if (
        offer.id === numericId ||
        (offer.title && offer.title.trim().toLocaleLowerCase() == property) ||
        (offer.offer_tags && offer.offer_tags.map((tag) => tag.trim().toLocaleLowerCase()).indexOf(property) !== -1) ||
        (offer.slug && offer.slug.toLocaleLowerCase() == property)
      ) {
        return offer.id;
      }
    }
    return undefined;
  }
}
