import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { RecruiteeClient } from './RecruiteeClient';

describe('RecruiteeClient.findCandidatesByPhone', () => {
  let mock: MockAdapter;
  const client = new RecruiteeClient({ accessToken: 'secret', companyDomain: '1' });
  const url = 'https://api.recruitee.com/c/1/search/new/candidates';
  const hit = (id: number, phones: string[]) => ({ id, phones, emails: [], created_at: '2026-11-24T10:03:00Z', placements: [{ offer: { id: 5 } }] });

  beforeEach(() => {
    mock = new MockAdapter(axios);
  });
  afterEach(() => mock.restore());

  it('finds a profile whatever the formatting, and ignores other numbers', async () => {
    const queries: string[] = [];
    mock.onGet(url).reply((config) => {
      queries.push(JSON.parse(config.params.filters_json)[0].query);
      return [200, { hits: [hit(1, ['+420 607 111 222']), hit(2, ['607 111 223'])], total: 2 }];
    });
    const found = await client.findCandidatesByPhone('+420607111222');
    expect(found).toEqual([{ id: 1, emails: [], phones: ['+420 607 111 222'], createdAt: '2026-11-24T10:03:00Z', offerIds: [5] }]);
    expect(queries).toEqual(['+420607111222', '607111222', '607 111 222']);
  });

  it('does not search for a number too short to identify anyone', async () => {
    expect(await client.findCandidatesByPhone('12345')).toEqual([]);
    expect(mock.history.get).toHaveLength(0);
  });

  it('throws on an unexpected response instead of reporting nobody', async () => {
    mock.onGet(url).reply(200, { message: 'nope' });
    await expect(client.findCandidatesByPhone('+420607111222')).rejects.toThrow('no "hits" array');
  });
});
