import { ActionButton } from "@/components/action-button";
import { QueryState } from "./query-state";

export function PageState({
  query,
  empty,
  more,
}: {
  query: {
    data?: { pages: { data: readonly unknown[] }[] };
    error: Error | null;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    hasNextPage: boolean;
    fetchNextPage: () => Promise<unknown>;
    refetch: () => Promise<unknown>;
  };
  empty?: string;
  more: string;
}) {
  return (
    <>
      {query.error ||
      !query.data ||
      (empty && !query.data.pages.some((page) => page.data.length)) ? (
        <QueryState
          loading={!query.data && query.isFetching}
          error={query.error}
          empty={query.data ? empty : "Waiting for a connection."}
          retry={() => void query.refetch()}
        />
      ) : null}
      {query.hasNextPage ? (
        <ActionButton
          variant="secondary"
          loading={query.isFetchingNextPage}
          onPress={() => query.fetchNextPage()}
        >
          {more}
        </ActionButton>
      ) : null}
    </>
  );
}
