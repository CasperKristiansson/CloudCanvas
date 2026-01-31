import { useCallback, useEffect, useState } from "react";

import {
  getUserFromTokens,
  getValidTokens,
  handleAuthCallback,
  isAuthCallback,
  logout as performLogout,
  startLogin,
  type AuthUser,
} from "./auth";
import { clearTokens } from "./storage";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  error?: string;
  isHandlingCallback: boolean;
};

export const useAuth = (): {
  state: AuthState;
  login: () => void;
  logout: () => void;
} => {
  const [state, setState] = useState<AuthState>({
    status: "loading",
    user: null,
    isHandlingCallback: false,
  });

  useEffect(() => {
    let active = true;

    const run = async () => {
      try {
        if (isAuthCallback()) {
          if (active) {
            setState((prev) => ({
              ...prev,
              isHandlingCallback: true,
              error: undefined,
            }));
          }
          await handleAuthCallback();
        }
        const tokens = await getValidTokens();
        if (!active) {
          return;
        }
        const user = getUserFromTokens(tokens);
        setState({
          status: tokens ? "authenticated" : "unauthenticated",
          user,
          isHandlingCallback: false,
        });
      } catch (error) {
        clearTokens();
        if (!active) {
          return;
        }
        setState({
          status: "unauthenticated",
          user: null,
          isHandlingCallback: false,
          error: (error as Error).message || "Authentication failed",
        });
      }
    };

    run();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(() => {
    startLogin();
  }, []);

  const logout = useCallback(() => {
    performLogout();
  }, []);

  return { state, login, logout };
};
