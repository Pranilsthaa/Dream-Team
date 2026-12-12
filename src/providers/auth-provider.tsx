import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";

import { useStore } from "zustand";

import { bindApiSession } from "@/lib/api/client";
import { useSpectatorSelection } from "@/features/leagues/spectator-selection";
import { usePendingFantasyInvite } from "@/features/fantasy/pending-invite";
import { authApi } from "@/features/auth/api";
import { SessionController } from "@/features/auth/session-controller";
import { createSessionStorage } from "@/features/auth/session-storage";

const AuthContext = createContext<SessionController | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const client = useQueryClient();
  const [controller] = useState(
    () => new SessionController(authApi, createSessionStorage()),
  );

  useEffect(() => {
    const release = bindApiSession(controller);
    const unsubscribe = controller.store.subscribe((next, previous) => {
      if (previous.user?.id !== next.user?.id) {
        const invite = usePendingFantasyInvite.getState().pending;
        if (invite?.accountId && invite.accountId !== next.user?.id) {
          usePendingFantasyInvite.setState({ pending: null });
        }
        useSpectatorSelection.getState().setAccount(next.user?.id);
        client.cancelQueries();
        client.removeQueries();
      }
    });
    controller.restore();
    return () => { unsubscribe(); release(); };
  }, [client, controller]);

  return <AuthContext value={controller}>{children}</AuthContext>;
}

export function useAuth() {
  const controller = useContext(AuthContext);
  if (!controller) throw new Error("useAuth requires AuthProvider.");
  const session = useStore(controller.store);
  return { controller, session };
}
