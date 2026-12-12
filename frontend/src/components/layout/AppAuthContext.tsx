"use client";

import { createContext, useContext } from "react";

export interface AppAuthUser {
  id: string;
  github?: { username?: string | null; subject?: string | null } | null;
  email?: { address?: string | null } | null;
  wallet?: { address?: string | null } | null;
}

export interface AppAuthState {
  ready: boolean;
  authenticated: boolean;
  user: AppAuthUser | null;
  login: () => void;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  privyConfigured: boolean;
  authUnavailableMessage: string | null;
}

export const DEFAULT_UNCONFIGURED_AUTH: AppAuthState = {
  ready: true,
  authenticated: false,
  user: null,
  login: () => {},
  logout: async () => {},
  getAccessToken: async () => null,
  privyConfigured: false,
  authUnavailableMessage: null
};

export const AppAuthContext = createContext<AppAuthState>(DEFAULT_UNCONFIGURED_AUTH);

export function useAppAuth(): AppAuthState {
  return useContext(AppAuthContext);
}
