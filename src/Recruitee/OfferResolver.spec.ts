import { OfferResolver } from './OfferResolver';
import { MockRecruiteeClient } from '../TestUtils/MockRecruiteeClient';
import { webhookDevOffer, UXDesignerOffer } from '../TestUtils/offers';

describe('OfferResolver', () => {
  let recruitee: MockRecruiteeClient;
  const talentPool = { id: 966551, title: 'Product Development 🎯', slug: 'product-development', kind: 'talent_pool', status: 'active' };

  beforeEach(() => {
    recruitee = new MockRecruiteeClient([UXDesignerOffer, webhookDevOffer]);
    recruitee.offersById = [talentPool, { id: 777, title: 'Old job', slug: 'old-job', status: 'archived' }];
  });

  it('prefers a match among active offers', async () => {
    const resolver = new OfferResolver(recruitee, 999);
    expect(await resolver.resolve({ position: 'UX Designer', internalPositionName: null })).toEqual({ offerId: 2, via: 'match', how: 'exact', title: 'UX Designer', byId: false });
  });

  it('accepts an explicit id of an offer outside the active list, such as a talent pool', async () => {
    const resolver = new OfferResolver(recruitee, 999);
    expect(await resolver.resolve({ position: 'Whatever', internalPositionName: ' 966551 ' })).toEqual({
      offerId: 966551,
      via: 'explicit-id',
      title: 'Product Development 🎯',
      byId: true,
    });
  });

  it('does not accept an explicit id of an archived offer', async () => {
    const resolver = new OfferResolver(recruitee, 999);
    expect(await resolver.resolve({ position: 'Whatever', internalPositionName: '777' })).toEqual({ offerId: 999, via: 'fallback' });
  });

  it('falls back when nothing matches', async () => {
    const resolver = new OfferResolver(recruitee, 999);
    expect(await resolver.resolve({ position: 'Product Manager', internalPositionName: 'product' })).toEqual({
      offerId: 999,
      via: 'fallback',
    });
  });

  it('returns undefined when nothing matches and there is no fallback', async () => {
    const resolver = new OfferResolver(recruitee);
    expect(await resolver.resolve({ position: 'Product Manager', internalPositionName: 'product' })).toBeUndefined();
  });

  describe('similar names', () => {
    const pm = { id: 101, title: '🎯 Product Manager', slug: 'product-manager-2', status: 'published' };
    const applied = { id: 102, title: '🧠 Applied AI Engineer', slug: 'applied-ai', status: 'published' };

    it('ignores emoji, spacing, punctuation and case before anything is guessed', async () => {
      recruitee.offers = [{ id: 241008, title: '🤖Software Engineer (AI-native)', slug: 'fullstack', status: 'published' }, applied];
      const resolver = new OfferResolver(recruitee, 999);
      expect(await resolver.resolve({ position: '🤖 Software Engineer (AI-native)', internalPositionName: 'Software Engineer (AI-native)' })).toMatchObject({
        offerId: 241008,
        via: 'match',
        how: 'normalized',
      });
    });

    it('accepts the single clearly similar offer and marks it as a guess', async () => {
      recruitee.offers = [pm, applied];
      const resolver = new OfferResolver(recruitee, 999);
      expect(await resolver.resolve({ position: '🧠 AI Engineer', internalPositionName: 'ai' })).toMatchObject({
        offerId: 102,
        via: 'match',
        how: 'similar',
        byId: false,
      });
    });

    it('does not guess between two equally similar offers', async () => {
      recruitee.offers = [
        { id: 103, title: 'Product Manager (growth)', slug: 'pm-growth', status: 'published' },
        { id: 104, title: 'Product Manager (platform)', slug: 'pm-platform', status: 'published' },
      ];
      const resolver = new OfferResolver(recruitee, 999);
      expect(await resolver.resolve({ position: 'Product Manager', internalPositionName: null })).toMatchObject({ via: 'fallback' });
    });

    it('does not guess from a loose resemblance', async () => {
      recruitee.offers = [pm, applied];
      const resolver = new OfferResolver(recruitee, 999);
      expect(await resolver.resolve({ position: 'Product Designer', internalPositionName: 'product' })).toMatchObject({ via: 'fallback' });
      expect(await resolver.resolve({ position: 'Software Engineer (AI-native)', internalPositionName: null })).toMatchObject({ via: 'fallback' });
    });

    it('can be switched off', async () => {
      recruitee.offers = [pm, applied];
      const resolver = new OfferResolver(recruitee, 999, false);
      expect(await resolver.resolve({ position: '🧠 AI Engineer', internalPositionName: 'ai' })).toMatchObject({ via: 'fallback' });
    });
  });
});
