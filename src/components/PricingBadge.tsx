import { DEFAULT_ANNUAL_FEE_SOL, RESCUE_FEE_PCT } from '@/lib/constants';

interface Props {
    annualFeeSol?: number;
}

const PricingBadge = ({ annualFeeSol = DEFAULT_ANNUAL_FEE_SOL }: Props) => (
    <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-primary/30 bg-primary/[0.06] px-4 py-2 text-[13px]">
        <span className="font-mono font-semibold text-primary">{annualFeeSol} SOL / year</span>
        <span className="h-1 w-1 rounded-full bg-border-strong" />
        <span className="text-foreground/80">Auto-renewed from vault balance</span>
        <span className="h-1 w-1 rounded-full bg-border-strong" />
        <span className="text-foreground/80">{RESCUE_FEE_PCT}% Kill Switch / Claim fee</span>
        <span className="h-1 w-1 rounded-full bg-border-strong" />
        <span className="text-foreground/80">Locked for life · up to 10 SOL per V1 vault</span>
    </div>
);

export default PricingBadge;
