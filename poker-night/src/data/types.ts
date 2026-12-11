/** All money values are integers in agorot (1 ₪ = 100). Never floats. */
export type Agorot = number;
export type ID = string;

export type PayMethod = 'bit' | 'paybox' | 'cash' | 'transfer' | 'other';
export type PayProvider = 'bit' | 'paybox' | 'other' | 'none';
export type Role = 'admin' | 'viewer';

export interface Settings {
  groupName: string;
  defaultBuyIn: Agorot;
  payment: { provider: PayProvider; url: string; label: string };
  /** Demo only. A real deployment checks credentials on the server. */
  adminPin: string;
  /** Simulated private view token; a real deployment issues a signed server token. */
  viewToken: string;
  viewer: { amounts: boolean; everyone: boolean; history: boolean };
}

export interface Player {
  id: ID;
  name: string;
  nickname: string;
  /** index into the chip colour palette */
  color: number;
  archived: boolean;
  createdAt: number;
}

export interface Night {
  id: ID;
  name: string;
  /** local date, YYYY-MM-DD */
  date: string;
  buyIn: Agorot;
  status: 'active' | 'closed';
  participants: ID[];
  createdAt: number;
  closedAt?: number;
}

export interface Entry {
  id: ID;
  nightId: ID;
  playerId: ID;
  kind: 'buyin' | 'payment';
  amount: Agorot;
  at: number;
  method?: PayMethod;
  note?: string;
  voided?: { at: number; reason: string };
  correctionOf?: ID;
}

export interface AuditEvent {
  id: ID;
  at: number;
  actor: Role;
  type: string;
  text: string;
  nightId?: ID;
  playerId?: ID;
  /** change made after the night was closed */
  late?: boolean;
}

export interface State {
  v: 1;
  mode: 'demo' | 'live';
  rev: number;
  savedAt: number;
  settings: Settings;
  players: Player[];
  nights: Night[];
  entries: Entry[];
  audit: AuditEvent[];
}

export type PayStatus = 'none' | 'unpaid' | 'partial' | 'paid';
