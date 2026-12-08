import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

/** V1 scope statement + lifetime-locked terms. Shown on the pricing / Create Vault card. */
const V1CapNotice = ({ className }: { className?: string }) => (
    <div className={cn('flex gap-3 rounded-lg border border-primary/25 bg-primary/[0.04] p-3 text-xs leading-relaxed', className)}>
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-1">
            <p className="text-foreground/90">
                DeadBolt V1 supports vaults up to <span className="font-semibold">10 SOL</span> (making the most sense from 1–10 SOL and up); V2 will launch
                as a separate contract for larger vaults and staking.
            </p>
            <p className="text-muted-foreground">Each vault permanently locks in today's 0.15 SOL/yr and 0.5% terms for life.</p>
        </div>
    </div>
);

export default V1CapNotice;
