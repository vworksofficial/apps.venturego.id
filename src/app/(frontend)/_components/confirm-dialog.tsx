'use client'

/**
 * Konfirmasi beranimasi pengganti window.confirm / window.prompt (docs/DESAIN.md).
 * `ConfirmDialog`: tampil selama terpasang; cocok bila proses dan galatnya ikut ditampilkan.
 * `useConfirm`: bentuk ringkas, `if (!(await confirm({...}))) return`.
 */
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { FormAlert, ProgressButton } from './ui'

export function ConfirmDialog({
  title,
  subtitle,
  children,
  tone = 'danger',
  confirmLabel,
  cancelLabel = 'Batal',
  pending = false,
  pendingLabel,
  error,
  disabledReason,
  onConfirm,
  onCancel,
}: {
  title: string
  subtitle?: ReactNode
  /** Sebutkan akibat tindakannya, bukan hanya "Yakin?" */
  children: ReactNode
  tone?: 'danger' | 'primary'
  confirmLabel: string
  cancelLabel?: string
  pending?: boolean
  pendingLabel?: string
  error?: string
  disabledReason?: string | false
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  // Layout effect: close() harus jalan sebelum elemen dilepas supaya fokus kembali ke tombol asal.
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      aria-describedby={`${id}-body`}
      aria-labelledby={`${id}-title`}
      className="confirm-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) onCancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel()
      }}
      onClose={(event) => {
        // Browser dapat menutup paksa pada Esc kedua; samakan keadaan React dengan layar.
        if (event.currentTarget.open) return
        if (pending) event.currentTarget.showModal()
        else onCancel()
      }}
      ref={ref}
      role="alertdialog"
    >
      <div className="p-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`pop grid size-10 shrink-0 place-items-center rounded-full ${
              tone === 'danger'
                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                : 'bg-[var(--primary-soft)] text-[var(--primary)]'
            }`}
          >
            <svg
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                d={
                  tone === 'danger'
                    ? 'M12 9v4m0 3.5h.01M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z'
                    : 'M12 11v5m0-8.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'
                }
              />
            </svg>
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 className="text-base font-bold text-[var(--ink)]" id={`${id}-title`}>
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-[var(--muted)]">{subtitle}</p>}
          </div>
        </div>
        <div className="mt-4 space-y-2 text-sm leading-relaxed text-slate-700" id={`${id}-body`}>
          {children}
        </div>
        {error && (
          <div className="mt-4">
            <FormAlert>{error}</FormAlert>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            className="btn btn-sm border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            disabled={pending}
            onClick={onCancel}
            type="button"
          >
            {cancelLabel}
          </button>
          <ProgressButton
            className="btn-sm"
            disabledReason={disabledReason}
            onClick={onConfirm}
            pending={pending}
            pendingLabel={pendingLabel}
            type="button"
            variant={tone}
          >
            {confirmLabel}
          </ProgressButton>
        </div>
      </div>
    </dialog>
  )
}

type ConfirmOptions = {
  title: string
  subtitle?: ReactNode
  body: ReactNode
  confirmLabel: string
  tone?: 'danger' | 'primary'
}
type ReasonOptions = ConfirmOptions & { reasonLabel: string; reasonPlaceholder?: string }
type Request = ConfirmOptions &
  Partial<ReasonOptions> & { resolve: (answer: string | null) => void }

/**
 * const { confirm, askReason, dialog } = useConfirm() → pasang {dialog} di JSX.
 * `confirm` menjawab true/false; `askReason` menjawab alasan yang ditulis, atau null bila batal.
 */
export function useConfirm() {
  const [request, setRequest] = useState<Request | null>(null)
  const [reason, setReason] = useState('')
  const reasonId = useId()

  const open = useCallback(
    (options: ConfirmOptions | ReasonOptions) =>
      new Promise<string | null>((resolve) => {
        setReason('')
        setRequest({ ...options, resolve })
      }),
    [],
  )
  const confirm = useCallback(
    async (options: ConfirmOptions) => (await open(options)) !== null,
    [open],
  )
  const askReason = useCallback((options: ReasonOptions) => open(options), [open])

  const settle = (answer: string | null) => {
    request?.resolve(answer)
    setRequest(null)
  }

  const dialog = request && (
    <ConfirmDialog
      confirmLabel={request.confirmLabel}
      disabledReason={!!request.reasonLabel && !reason.trim() && 'Tulis alasannya dulu.'}
      onCancel={() => settle(null)}
      onConfirm={() => settle(reason.trim())}
      subtitle={request.subtitle}
      title={request.title}
      tone={request.tone}
    >
      {request.body}
      {request.reasonLabel && (
        <div className="pt-1">
          <label className="mb-1.5 block font-semibold text-[var(--ink)]" htmlFor={reasonId}>
            {request.reasonLabel}
          </label>
          <textarea
            className="w-full rounded-xl border border-[var(--line-strong)] bg-white px-3 py-2 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
            id={reasonId}
            onChange={(event) => setReason(event.target.value)}
            placeholder={request.reasonPlaceholder}
            rows={2}
            value={reason}
          />
        </div>
      )}
    </ConfirmDialog>
  )

  return { confirm, askReason, dialog }
}
