export const OPENING_STOCK = 142.8;

// Each live tab writes only its own cumulative gains and losses (integer cents).
// Taking each component's maximum makes repeated and out-of-order updates safe.
export type MarketRow = { writer: string; gains: number; losses: number };
export class CompanyMarket {
  readonly rows = new Map<string, MarketRow>();
  private netCents = 0;
  get price() { return Math.max(1000, Math.round(OPENING_STOCK * 100) + this.netCents) / 100; }

  merge(input: unknown): MarketRow | null {
    if (!input || typeof input !== 'object') return null;
    const { writer, gains, losses } = input as MarketRow;
    if (typeof writer !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(writer)) return null;
    if (![gains, losses].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12)) return null;
    const old = this.rows.get(writer) ?? { writer, gains: 0, losses: 0 };
    const row = { writer, gains: Math.max(old.gains, gains), losses: Math.max(old.losses, losses) };
    if (row.gains === old.gains && row.losses === old.losses) return null;
    this.netCents += row.gains - old.gains - (row.losses - old.losses);
    this.rows.set(writer, row);
    return row;
  }

  change(writer: string, delta: number) {
    const cents = Math.round(100 * delta);
    const current = this.rows.get(writer) ?? { writer, gains: 0, losses: 0 };
    return this.merge({ writer, gains: current.gains + Math.max(0, cents), losses: current.losses + Math.max(0, -cents) });
  }
}
