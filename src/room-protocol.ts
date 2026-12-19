export const appId = 'harrisong/cog-in-a-corp/office-v1';
export const snapshotAction = 'office-positions';
export const botCount = 201;
export type RoomMember = { id: string; name: string; human: boolean; role?: import('./data').Role };
export type CheckIn = { index: number; from: string; action?: string };
export type OpenCoworker = (id: string, name: string, send: (action: string) => Promise<string>) => void;
export function validCheckIn(value: CheckIn) {
  return value && Number.isInteger(value.index) && typeof value.from === 'string' && value.from.length > 0 && value.from.length <= 24;
}
