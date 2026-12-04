import { Loader2 } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { explorerAddress, shortAddress } from '@/lib/constants';
import FiatValue from './FiatValue';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    balanceSol: number;
    /** The vault's immutable safe wallet: the only place close_vault can send funds. */
    safeWallet: string;
    /** True when no separate safe wallet was set (safe = backup wallet). */
    safeIsBackup: boolean;
    /** Number of SPL tokens still held. Closing is blocked until they're withdrawn. */
    tokensHeld: number;
    busy: boolean;
    onConfirm: () => Promise<boolean>;
}

/** Owner-only free exit: 100% of SOL + storage rent to the Safe Cold Wallet, 0% protocol fee, account closed. */
const CloseVaultDialog = ({ open, onOpenChange, balanceSol, safeWallet, safeIsBackup, tokensHeld, busy, onConfirm }: Props) => (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle className="font-display tracking-tight">Close vault & reclaim rent</AlertDialogTitle>
                <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm">
                        <p>
                            For your protection, all normal withdrawals and vault closures route directly to your immutable{' '}
                            <span className="font-semibold text-foreground">Safe Cold Wallet</span> with{' '}
                            <span className="font-semibold text-foreground">0% protocol fee</span>. Even a stolen owner key can't send these funds anywhere else.
                        </p>
                        <div className="space-y-1 rounded-md bg-surface-sunken px-3 py-2 text-foreground">
                            <div className="font-mono">
                                {balanceSol.toFixed(4)} SOL + rent <FiatValue sol={balanceSol} className="text-xs text-muted-foreground" />
                            </div>
                            <div className="text-xs text-muted-foreground">
                                Goes to{' '}
                                <a href={explorerAddress(safeWallet)} target="_blank" rel="noreferrer" className="font-mono text-foreground underline-offset-2 hover:underline">
                                    {shortAddress(safeWallet, 6)}
                                </a>
                                {safeIsBackup && ' (also your backup wallet, because no separate safe wallet was set)'}
                            </div>
                        </div>
                        <p>
                            The vault, its timer, Emergency Kill Switch and 90-Day Claim stop existing, and this vault ID can't be reused. Use this to exit or
                            to self-migrate to V2.
                        </p>
                        {tokensHeld > 0 && (
                            <p className="rounded-md border border-warning/40 bg-warning/[0.08] px-3 py-2 text-foreground">
                                This vault still holds {tokensHeld} SPL token{tokensHeld === 1 ? '' : 's'}. Withdraw {tokensHeld === 1 ? 'it' : 'them'} first.
                            </p>
                        )}
                    </div>
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Keep vault</AlertDialogCancel>
                <button
                    type="button"
                    disabled={busy || tokensHeld > 0}
                    onClick={async () => {
                        if (await onConfirm()) onOpenChange(false);
                    }}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50"
                >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Close vault · 0% fee
                </button>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
);

export default CloseVaultDialog;
