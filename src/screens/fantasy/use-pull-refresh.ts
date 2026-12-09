import { useState } from "react";

// Polling and pagination update the same queries, but only a pull should show the refresh control.
export function usePullRefresh(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  async function onRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }
  return { refreshing, onRefresh };
}
