import { createContext, useContext } from 'react';
import type { Session } from './api';

export const AccountContext = createContext<Session | null>(null);

export function useAccount() {
  return useContext(AccountContext);
}
