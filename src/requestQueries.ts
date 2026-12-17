import { QueryClient, useQuery } from '@tanstack/react-query'
import { trpc } from './trpc'

// Only client-side loaders and the browser provider share a cache.
export const browserQueries = new QueryClient({ defaultOptions: { queries: { retry: false } } })
export const listQuery = {
  queryKey: ['requests'],
  queryFn: () => trpc.listRequests.query(),
  staleTime: Infinity,
}
export const detailQuery = (id: string) => ({
  queryKey: ['request', id],
  queryFn: () => trpc.requestDetails.query(id),
  staleTime: Infinity,
})

export function useStatusPoll(ids: string[], includeTotal = false) {
  const { data } = useQuery({
    // Scrolling changes the visible IDs without restarting the table's timer.
    queryKey: ['requestStatuses', includeTotal ? 'list' : ids],
    queryFn: ({ signal }) => trpc.requestStatuses.query({ ids, includeTotal }, { signal }),
    enabled: includeTotal || ids.length > 0,
    initialData: { statuses: [], total: null },
    // An identical poll must retry a failed list or detail refresh.
    structuralSharing: false,
    staleTime: 30_000,
    gcTime: 0,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: false,
  })
  return data
}
