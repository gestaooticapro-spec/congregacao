'use client'

import { useEffect, useId, useRef } from 'react'
import { AlertTriangle, Loader2, MapPin, MapPinOff, WifiOff } from 'lucide-react'

export type PendingPin = {
    quadraId: number
    acao: 'colocar' | 'remover'
}

type ConfirmarPinDialogProps = {
    pendingPin: PendingPin | null
    saving: boolean
    error: string | null
    onConfirm: () => void
    onClose: () => void
}

export default function ConfirmarPinDialog({
    pendingPin,
    saving,
    error,
    onConfirm,
    onClose,
}: ConfirmarPinDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null)
    const cancelButtonRef = useRef<HTMLButtonElement>(null)
    const savingRef = useRef(saving)
    const titleId = useId()
    const descId = useId()

    useEffect(() => {
        savingRef.current = saving
    }, [saving])

    // Sync React state with native modal <dialog>
    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return

        if (pendingPin) {
            if (!dialog.open) {
                dialog.showModal()
                cancelButtonRef.current?.focus()
            }
        } else if (dialog.open) {
            dialog.close()
        }
    }, [pendingPin])

    // Light-dismiss fallback for browsers without <dialog closedby> (e.g. Safari)
    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

        const isOutside = (e: PointerEvent) => {
            const rect = dialog.getBoundingClientRect()
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            )
        }

        let pressedOutside = false
        const handlePointerDown = (e: PointerEvent) => {
            pressedOutside = isOutside(e)
        }
        const handlePointerUp = (e: PointerEvent) => {
            if (dialog.open && !savingRef.current && pressedOutside && isOutside(e)) {
                dialog.close()
            }
            pressedOutside = false
        }

        dialog.addEventListener('pointerdown', handlePointerDown)
        dialog.addEventListener('pointerup', handlePointerUp)
        return () => {
            dialog.removeEventListener('pointerdown', handlePointerDown)
            dialog.removeEventListener('pointerup', handlePointerUp)
        }
    }, [])

    const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
        if (savingRef.current) {
            e.preventDefault()
        }
    }

    const handleClose = () => {
        const dialog = dialogRef.current
        if (dialog) {
            dialog.returnValue = ''
        }
        if (!savingRef.current) {
            onClose()
        }
    }

    const isColocar = pendingPin?.acao === 'colocar'
    const isConnectionError = Boolean(error && /internet|conexão/i.test(error))

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            aria-describedby={descId}
            onCancel={handleCancel}
            onClose={handleClose}
            {...({ closedby: saving ? 'none' : 'any' } as Record<string, string>)}
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[1px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
            <div className="p-6">
                <div className="mb-4 flex items-start gap-3">
                    <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                            isColocar
                                ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                                : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                        }`}
                    >
                        {isColocar ? <MapPin className="h-5 w-5" /> : <MapPinOff className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0">
                        <h1 id={titleId} className="text-lg font-bold leading-snug">
                            {pendingPin
                                ? isColocar
                                    ? `Colocar pin na quadra ${pendingPin.quadraId}?`
                                    : `Remover pin da quadra ${pendingPin.quadraId}?`
                                : ''}
                        </h1>
                        <p id={descId} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                            {pendingPin
                                ? isColocar
                                    ? `Confirme para marcar a quadra ${pendingPin.quadraId} como feita. O salvamento é automático.`
                                    : `Confirme para retirar o pin da quadra ${pendingPin.quadraId}. Ela voltará a ficar pendente.`
                                : ''}
                        </p>
                    </div>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200"
                    >
                        {isConnectionError ? (
                            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                        ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                        )}
                        <p>{error}</p>
                    </div>
                )}

                <div className="flex items-center justify-end gap-2">
                    <button
                        ref={cancelButtonRef}
                        type="button"
                        autoFocus
                        disabled={saving}
                        onClick={() => {
                            if (!savingRef.current) {
                                dialogRef.current?.close()
                            }
                        }}
                        className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onConfirm}
                        className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                            isColocar
                                ? 'bg-green-600 hover:bg-green-700'
                                : 'bg-red-600 hover:bg-red-700'
                        }`}
                    >
                        {saving ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Salvando...
                            </>
                        ) : error ? (
                            'Tentar novamente'
                        ) : isColocar ? (
                            'Colocar pin'
                        ) : (
                            'Remover pin'
                        )}
                    </button>
                </div>
            </div>
        </dialog>
    )
}
