import { useEffect } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { ENV } from "../../core/config/env";
import { useAuthStore } from "../auth/store/authStore";

// Socket events contain no business data. REST rechecks permissions and recovers
// missed events on every connection; existing polling remains a fallback.
export function useNotificationRealtime() {
  const client = useQueryClient();
  const scope = useAuthStore(state => state.user?.organization_id);
  useEffect(() => {
    if (!scope || false) return;
    const base = new URL(ENV.API_BASE_URL, window.location.origin);
    const socket = io(base.origin, {
      path: "/socket.io", autoConnect: false, withCredentials: true,
      auth: done => done({ token: useAuthStore.getState().accessToken, portal: "calibration" }),
      reconnectionDelay: 1000, reconnectionDelayMax: 15000,
    });
    const refresh = () => {
      for (const key of ["notifications", "inwards", "outwards", "gauges", "calibration-requests"]) void client.invalidateQueries({ queryKey: [key] });
    };
    socket.on("connect", refresh);
    socket.on("notifications:changed", refresh);
    let previous: string | null = null;
    let lastAttempt = 0;
    const sync = () => {
      const token = useAuthStore.getState().accessToken;
      if (token !== previous) {
        previous = token;
        socket.disconnect();
        if (token) { lastAttempt = Date.now(); socket.connect(); }
      } else if (token && !socket.connected && !socket.active && Date.now() - lastAttempt >= 30_000) {
        // Server-side scope checks can close a namespace during a temporary
        // outage. Retry conservatively; transport reconnects use Socket.IO.
        lastAttempt = Date.now(); socket.connect();
      }
    };
    sync();
    const timer = window.setInterval(sync, 5000);
    return () => { window.clearInterval(timer); socket.removeAllListeners(); socket.disconnect(); };
  }, [client, scope]);
}
