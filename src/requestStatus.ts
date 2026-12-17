export const labels = { draft: 'Draft', open: 'Open', in_progress: 'In progress', closed: 'Completed', rejected: 'Rejected' }
export type Status = keyof typeof labels
export const statusGroup: Record<Status, 'draft' | 'pending' | 'completed'> = {
  draft: 'draft',
  open: 'pending',
  in_progress: 'pending',
  closed: 'completed',
  rejected: 'completed',
}
export const transitions: Record<Status, Status[]> = {
  draft: [],
  open: ['in_progress', 'rejected'],
  in_progress: ['open', 'closed', 'rejected'],
  closed: [],
  rejected: [],
}
