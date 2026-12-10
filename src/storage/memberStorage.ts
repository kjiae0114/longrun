import { accountAction, api, ApiError } from '../account/api';
import type { Session, User } from '../account/api';
import { parsePlay } from '../domain/play';
import type { Play } from '../domain/play';
import { createPlayStore, PlayStoreError, STORAGE_KEY } from './playStore';
import type { PlayStore } from './playStore';

interface MemberSnapshot {
  session: Session & { user: User };
  revision: number;
  data: string;
}

let member: MemberSnapshot | null = null;
let saving = false;

export async function loadMemberStorage(session: Session & { user: User }) {
  const snapshot = await api<{ revision: number; plays: unknown[] }>(`plays/${session.user.id}`);
  if (!Number.isSafeInteger(snapshot.revision) || !Array.isArray(snapshot.plays)
    || snapshot.plays.some((play) => parsePlay(play) === null)) {
    throw new PlayStoreError('READ_FAILED');
  }
  member = { session, revision: snapshot.revision, data: JSON.stringify(snapshot.plays) };
}

export function clearMemberStorage() {
  member = null;
}

const guestStore = createPlayStore({ getStorage: () => window.localStorage });

export const playStore = createPlayStore({
  getStorage: () => ({
    getItem: (key) => member === null ? window.localStorage.getItem(key) : member.data,
    setItem: (key, value) => {
      if (member !== null) throw new PlayStoreError('WRITE_FAILED');
      window.localStorage.setItem(key, value);
    },
  }),
});

export async function mutatePlayStore<T>(action: (store: PlayStore) => T): Promise<T> {
  const current = member;
  if (current === null) return action(guestStore);
  if (saving) throw new PlayStoreError('WRITE_FAILED');

  let pending = current.data;
  const isolatedStore = createPlayStore({
    getStorage: () => ({
      getItem: () => pending,
      setItem: (_key, value) => { pending = value; },
    }),
  });
  const result = action(isolatedStore);
  if (pending === current.data) return result;

  saving = true;
  try {
    await accountAction(current.session, 'plays', 'PUT', {
      accountId: current.session.user.id,
      revision: current.revision,
      plays: JSON.parse(pending),
    });
    if (member === current) member = { ...current, data: pending, revision: current.revision + 1 };
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) throw new PlayStoreError('CONFLICT');
    throw new PlayStoreError('WRITE_FAILED');
  } finally {
    saving = false;
  }
}

function normalizeTimes(play: Play): Play {
  const iso = (value: string | null) => value === null ? null : new Date(value).toISOString();
  return {
    ...play,
    createdAt: new Date(play.createdAt).toISOString(),
    completedAt: iso(play.completedAt),
    deletedAt: iso(play.deletedAt),
  };
}

export async function importGuestPlays() {
  if (member === null) throw new PlayStoreError('WRITE_FAILED');
  if (window.localStorage.getItem(STORAGE_KEY) === null) return 0;
  const guest = JSON.parse(guestStore.exportBackup()) as { plays: Play[] };
  return mutatePlayStore((store) => {
    const backup = JSON.parse(store.exportBackup()) as { plays: Play[] };
    const ids = new Set(backup.plays.map((play) => play.id));
    const missing = guest.plays.filter((play) => !ids.has(play.id)).map(normalizeTimes);
    if (missing.length > 0) {
      store.importBackup(JSON.stringify({ ...backup, plays: [...backup.plays, ...missing] }));
    }
    return missing.length;
  });
}
