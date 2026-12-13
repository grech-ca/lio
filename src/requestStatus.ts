export const labels = { open: 'Open', in_progress: 'In progress', closed: 'Completed', rejected: 'Rejected' }
export type Status = keyof typeof labels
export const transitions: Record<Status, Status[]> = {
  open: ['in_progress', 'rejected'],
  in_progress: ['open', 'closed', 'rejected'],
  closed: [],
  rejected: [],
}
