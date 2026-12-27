export const lockedControl = (lockedReason: string | undefined) =>
  lockedReason ? { disabled: true, title: lockedReason } : {}

export const lockedText = (lockedReason: string | undefined) =>
  lockedReason ? { readonly: true, title: lockedReason } : {}
