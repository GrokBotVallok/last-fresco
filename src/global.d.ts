import type { Session } from './core/Session';

declare global {
  interface Window {
    __FRESKA__?: {
      session: Session | null;
      ready: boolean;
      error?: string;
    };
  }
}

export {};
