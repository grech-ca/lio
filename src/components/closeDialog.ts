// Keep the native dialog in the top layer until both exit animations finish.
export async function closeDialog(dialog: HTMLDialogElement | null) {
  if (!dialog?.open || dialog.inert) return
  dialog.inert = true
  dialog.dataset.closing = ''
  await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished))
  dialog.close()
  delete dialog.dataset.closing
  dialog.inert = false
}
