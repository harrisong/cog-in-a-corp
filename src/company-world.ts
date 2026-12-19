import { joinRoom, type MessageAction, type Room } from '@trystero-p2p/nostr';
import { CompanyMarket, type MarketRow } from './company-market';

export const teamGoals = { standup: 'Name the blocker', review: 'Read a teammate’s diff', ship: 'Ship a useful change', hero: 'Restore checkout' } as const;
export type Goal = keyof typeof teamGoals;
type Credit = { badge: string; name: string };
type Board = Partial<Record<Goal, Credit>>;
type Presence = { name: string; x: number; z: number; office: boolean };
type Listing = { company: string; founding: string; arrival: string };
const prefix = 'cog.district.v1.';
export const companySaveKey = (id: string) => `${prefix}shift.${id}`;
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
export const companyName = (id: string) => `Monolith · Office ${id.slice(0, 8).toUpperCase()}`;

export function lastCompany(): string {
  try { const id = localStorage.getItem(`${prefix}last`); return validId(id) ? id : ''; } catch { return ''; }
}

export function savedCompanies(): string[] {
  const start = companySaveKey('');
  try { return Object.keys(localStorage).filter(key => key.startsWith(start)).map(key => key.slice(start.length)).filter(validId).sort(); }
  catch { return []; }
}

// Goals are permanent room unlocks. Concurrent completions converge on the same
// credit without trusting wall clocks or replacing someone else's whole save.
export function mergeBoard(current: Board, incoming: unknown): Board {
  const merged = { ...current };
  if (!incoming || typeof incoming !== 'object') return merged;
  for (const goal of Object.keys(teamGoals) as Goal[]) {
    const credit = (incoming as Board)[goal];
    if (!credit || typeof credit.badge !== 'string' || credit.badge.length > 160 || !credit.badge || typeof credit.name !== 'string' || !credit.name || credit.name.length > 24) continue;
    const old = merged[goal];
    if (!old || credit.badge < old.badge || (credit.badge === old.badge && credit.name < old.name)) merged[goal] = { badge: credit.badge, name: credit.name };
  }
  return merged;
}

const config = { appId: 'harrisong.cog-in-a-corp.district.v1', identity: 'local' as const, maxReceiveBytes: 16384,
  ...(import.meta.env?.VITE_COG_RELAY_URL ? { relayConfig: { urls: [import.meta.env.VITE_COG_RELAY_URL] } } : {}) };

type Hooks = {
  quote: (price: number) => void;
  enter: (id: string) => void; changed: () => void; notice: (text: string) => void;
  position: () => Presence | null; peer: (id: string, position: Presence | null) => void;
};

export class CompanyWorld {
  market = new CompanyMarket();
  private readonly writer = crypto.randomUUID();
  private ticker?: MessageAction<MarketRow>;
  private marketStoragePrefix() { return `${prefix}market.${this.company}.`; }
  private readonly onStorage = (event: StorageEvent) => {
    if (!this.company || !event.key?.startsWith(this.marketStoragePrefix()) || !event.newValue) return;
    try {
      const merged = this.market.merge(JSON.parse(event.newValue));
      if (merged) {
        this.hooks.quote(this.market.price);
        void this.ticker?.send(merged).catch(() => {});
      }
    } catch { /* Ignore invalid or superseded storage events. */ }
  };
  company = '';
  board: Board = {};
  readonly people = new Map<string, Presence>();
  private readonly listings = new Map<string, Listing & { user: string }>();
  private directory: Room;
  private listing;
  private room?: Room;
  private boardAction?: MessageAction;
  private poseAction?: MessageAction;
  private waveAction?: MessageAction;
  private timer: ReturnType<typeof setInterval>;
  private scan?: ReturnType<typeof setTimeout>;
  private badge = '';
  private arrival = '';
  private proposing = false;
  founding = '';
  status = 'Scanning for online offices…';
  private stopped = false;

  constructor(private hooks: Hooks, private connect = joinRoom, private storage = () => localStorage) {
    this.directory = this.connect(config, 'office-directory');
    this.listing = this.directory.makeAction<Listing>('listing');
    const offer = this.directory.makeAction<{ office: string; invitation: string }, boolean>('found-office', { kind: 'request' });
    offer.onRequest((data, { userId }) => {
      if (!data || !validId(data.office) || !this.founding || data.invitation !== this.founding || !this.badge || userId >= this.badge || this.proposing) return false;
      this.enter(data.office);
      return true;
    });
    this.listing.onMessage((data, { peerId, userId }) => {
      if (!data || ![data.company, data.founding, data.arrival].every(value => value === '' || validId(value))) return;
      const previous = this.listings.get(peerId);
      this.listings.set(peerId, { ...data, user: userId });
      if (this.founding && data.founding && this.badge && this.badge < userId && !this.proposing) {
        const office = this.founding;
        this.proposing = true;
        void offer.request({ office, invitation: data.founding }, { target: peerId, timeoutMs: 4000 }).then(accepted => {
          if (accepted && this.founding === office) this.enter(office);
        }).catch(() => {}).finally(() => { this.proposing = false; });
      } else if (this.founding && data.company === this.founding) {
        this.enter(this.founding); // Recover a lost acceptance from the advertised office.
      } else if (previous?.company !== data.company || previous?.founding !== data.founding) this.hooks.changed();
    });
    this.directory.onPeerJoin(() => this.advertise());
    this.directory.onPeerLeave(({ peerId }) => { this.listings.delete(peerId); this.hooks.changed(); });
    this.directory.onError(() => { this.status = 'Discovery connection interrupted. Saved offices still work.'; this.hooks.changed(); });
    this.timer = setInterval(() => this.advertise(), 2500);
    window.addEventListener('storage', this.onStorage);
  }

  async ready() { this.badge = (await this.directory.getSelf()).userId; }

  offices() {
    const counts = new Map<string, Set<string>>();
    for (const { company, user } of [...this.listings.values(), { company: this.company, user: this.badge }]) {
      if (!company) continue;
      const members = counts.get(company) ?? new Set(); members.add(user); counts.set(company, members);
    }
    return [...counts].map(([id, members]) => ({ id, count: members.size })).sort((a, b) => a.count - b.count || a.id.localeCompare(b.id));
  }

  autoJoin() {
    clearTimeout(this.scan);
    this.founding = ''; this.arrival = crypto.randomUUID(); this.advertise();
    this.status = 'Looking for coworkers. If no office appears, yours will open in a moment.'; this.hooks.changed();
    this.scan = setTimeout(() => {
      if (this.company || this.stopped) return;
      const arrivals = [this.arrival, ...[...this.listings.values()].map(l => l.arrival).filter(Boolean)];
      this.enter(this.offices()[0]?.id ?? arrivals.sort()[0]);
    }, 4500);
  }

  toggleFounding() {
    clearTimeout(this.scan); this.arrival = '';
    this.founding = this.founding ? '' : crypto.randomUUID();
    this.status = this.founding ? 'Waiting for a second founder from another browser…' : 'Scanning for online offices…';
    this.advertise(); this.hooks.changed();
  }

  private advertise() {
    if (!this.stopped) void this.listing.send({ company: this.company, founding: this.founding, arrival: this.arrival }).catch(() => {});
  }

  enter(id: string) {
    if (!validId(id) || this.stopped || id === this.company) return;
    clearTimeout(this.scan);
    const next = this.connect(config, `office-${id}`);
    this.releaseRoom();
    this.room = next; this.company = id; this.founding = ''; this.arrival = ''; this.board = {};
    this.market = new CompanyMarket();
    try {
      const storage = this.storage();
      this.board = mergeBoard({}, JSON.parse(storage.getItem(`${prefix}board.${id}`) || '{}'));
      storage.setItem(`${prefix}last`, id);
      for (const key of Object.keys(storage)) {
        if (key.startsWith(this.marketStoragePrefix())) this.market.merge(JSON.parse(storage.getItem(key) || 'null'));
      }
    } catch { this.hooks.notice('Browser storage unavailable: this office may not be saved.'); }
    const board = next.makeAction('board'); this.boardAction = board;
    const ticker = next.makeAction<MarketRow>('market'); this.ticker = ticker;
    ticker.onMessage(data => {
      if (this.room !== next) return;
      const merged = this.market.merge(data);
      if (merged) this.saveMarketRow(merged);
    });
    const pose = next.makeAction('pose'); this.poseAction = pose;
    const waves = next.makeAction('wave'); this.waveAction = waves;
    board.onMessage(data => { if (this.room === next) this.updateBoard(data); });
    pose.onMessage((data, { peerId }) => {
      if (this.room !== next || !data || typeof data !== 'object') return;
      const p = data as Presence;
      if (typeof p.name !== 'string' || p.name.length > 24 || typeof p.office !== 'boolean' || !Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.abs(p.x) > 28 || Math.abs(p.z) > 21) return;
      const old = this.people.get(peerId);
      this.people.set(peerId, p); this.hooks.peer(peerId, p);
      if (old?.name !== p.name || old?.office !== p.office) this.hooks.changed();
    });
    waves.onMessage((_, { peerId }) => { if (this.room === next) this.hooks.notice(`${this.people.get(peerId)?.name || 'A coworker'} waved at you.`); });
    next.onPeerJoin(({ peerId }) => {
      if (this.room !== next) return;
      void board.send(this.board, { target: peerId }).catch(() => {});
      for (const row of this.market.rows.values()) void ticker.send(row, { target: peerId }).catch(() => {});
      this.broadcastPosition();
    });
    next.onPeerLeave(({ peerId }) => {
      if (this.room !== next) return;
      this.people.delete(peerId); this.hooks.peer(peerId, null); this.hooks.changed();
    });
    this.status = 'Office directory'; this.hooks.enter(id); this.advertise(); this.hooks.changed();
  }

  private updateBoard(data: unknown) {
    const merged = mergeBoard(this.board, data);
    if (JSON.stringify(merged) === JSON.stringify(this.board)) return;
    this.board = merged;
    try { this.storage().setItem(`${prefix}board.${this.company}`, JSON.stringify(merged)); } catch { this.hooks.notice('Team board could not be saved on this browser.'); }
    this.hooks.changed();
  }

  contribute(goal: Goal, name: string) {
    if (!this.company || this.board[goal] || !this.badge) return;
    this.updateBoard({ [goal]: { badge: this.badge, name } });
    void this.boardAction?.send(this.board).catch(() => {});
  }

  broadcastPosition() {
    const p = this.hooks.position();
    if (this.room && p) void this.poseAction?.send(p).catch(() => {});
  }

  wave() { void this.waveAction?.send(true).catch(() => {}); }

  private saveMarketRow(row: MarketRow) {
    try { this.storage().setItem(this.marketStoragePrefix() + row.writer, JSON.stringify(row)); }
    catch { this.hooks.notice('Company stock could not be saved on this browser.'); }
    this.hooks.quote(this.market.price);
  }

  moveStock(delta: number) {
    const row = this.market.change(this.writer, delta);
    if (row) { this.saveMarketRow(row); void this.ticker?.send(row).catch(() => {}); }
  }

  private releaseRoom() {
    for (const peer of this.people.keys()) this.hooks.peer(peer, null);
    this.people.clear();
    if (this.room) void this.room.leave().catch(() => {});
    this.room = undefined;
  }

  stop() {
    window.removeEventListener('storage', this.onStorage);
    this.stopped = true; clearTimeout(this.scan); clearInterval(this.timer);
    this.releaseRoom(); void this.directory.leave().catch(() => {});
  }
}
