import { Droplets, Loader2 } from 'lucide-react';
import { FAUCET_AMOUNT_SOL, useFaucet } from '@/hooks/useFaucet';
import { cn } from '@/lib/utils';

/** Devnet-only "get test SOL" button. Renders nothing on mainnet or when no wallet is connected. */
const FaucetButton = ({ className }: { className?: string }) => {
    const { available, requesting, request } = useFaucet();
    if (!available) return null;

    return (
        <button
            onClick={request}
            disabled={requesting}
            title="Devnet only, test SOL has no real value"
            className={cn(
                'inline-flex h-9 items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/15 disabled:opacity-60',
                className,
            )}
        >
            {requesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Droplets className="h-3.5 w-3.5" />}
            {requesting ? 'Requesting…' : `Get ${FAUCET_AMOUNT_SOL} test SOL`}
        </button>
    );
};

export default FaucetButton;
