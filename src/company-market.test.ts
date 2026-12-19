import { expect, it } from 'vitest';
import { CompanyMarket } from './company-market';

it('merges concurrent moves and stale replays without discounting or double counting either player', () => {
  const a = new CompanyMarket(), b = new CompanyMarket();
  const ada = '00000000-0000-4000-8000-000000000001';
  const bea = '00000000-0000-4000-8000-000000000002';
  const first = a.change(ada, 1.2)!;
  const latest = a.change(ada, -5)!;
  const other = b.change(bea, 9.4)!;
  b.merge(latest); b.merge(first); b.merge(latest); a.merge(other);
  expect(a.price).toBe(148.4);
  expect(b.price).toBe(a.price);
});
