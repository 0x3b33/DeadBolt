import { Loader2, Siren } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { shortAddress } from '@/lib/constants';
import FiatValue from './FiatValue';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: 'kill' | 'claim';
    destination: string;
    balanceSol: number;
    busy: boolean;
    /** Rescue fee locked into this vault at creation (bps). Defaults to 50 (0.5%). */
    feeBps?: number;
    onConfirm: () => Promise<boolean>;
}

const KillSwitchDialog = ({ open, onOpenChange, mode, destination, balanceSol, busy, feeBps = 50, onConfirm }: Props) => {
    const fee = (balanceSol * feeBps) / 10_000;
    const isKill = mode === 'kill';

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent className="border-danger/40 bg-popover">
                <AlertDialogHeader>
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-danger/15">
                        <Siren className="h-5 w-5 text-danger" />
                    </div>
                    <AlertDialogTitle className="font-display text-xl tracking-tight">
                        {isKill ? 'Trigger the Emergency Kill Switch?' : 'Run the 90-Day Claim?'}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {isKill
                            ? 'This permanently deactivates the vault and sweeps all funds to the safe cold wallet in one transaction. It cannot be undone.'
                            : 'The check-in window has lapsed. This deactivates the vault and releases all funds to the backup wallet. It cannot be undone.'}
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <dl className="space-y-2 rounded-lg border border-border bg-surface-sunken p-4 font-mono text-sm">
                    <div className="flex justify-between">
                        <dt className="text-muted-foreground">Destination</dt>
                        <dd>{shortAddress(destination, 6)}</dd>
                    </div>
                    <div className="flex justify-between">
                        <dt className="text-muted-foreground">Vault balance</dt>
                        <dd>{balanceSol.toFixed(4)} SOL</dd>
                    </div>
                    <div className="flex justify-between">
                        <dt className="text-muted-foreground">Rescue fee ({feeBps / 100}%, locked)</dt>
                        <dd>−{fee.toFixed(4)} SOL</dd>
                    </div>
                    <div className="flex justify-between border-t border-border pt-2 font-semibold">
                        <dt>You receive</dt>
                        <dd className="text-right text-safe">
                            {(balanceSol - fee).toFixed(4)} SOL
                            <FiatValue sol={balanceSol - fee} className="block text-xs font-normal text-muted-foreground" />
                        </dd>
                    </div>
                </dl>

                <p className="text-xs text-muted-foreground">
                    SOL and every SPL token in the vault (USDC etc.) are swept together in one transaction, so you sign once. After
                    confirmation you'll get a private valuation receipt with each asset's exact amount, the signature, UTC time and CoinGecko
                    USD/GBP spot prices.
                </p>

                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                    <button
                        onClick={async () => {
                            const ok = await onConfirm();
                            if (ok) onOpenChange(false);
                        }}
                        disabled={busy}
                        className="inline-flex h-10 items-center justify-center rounded-md bg-danger px-4 text-sm font-bold uppercase tracking-wider text-danger-foreground transition hover:brightness-110 disabled:opacity-60"
                    >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {isKill ? 'Sweep to safe wallet' : 'Release to backup'}
                    </button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
};

export default KillSwitchDialog;
