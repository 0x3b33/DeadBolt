import { COINGECKO_URL } from '@/lib/coingecko';
import { cn } from '@/lib/utils';

const CoinGeckoAttribution = ({ className }: { className?: string }) => (
    <p className={cn('text-[11px] text-muted-foreground', className)}>
        <a href={COINGECKO_URL} target="_blank" rel="noreferrer" className="underline decoration-border-strong underline-offset-2 hover:text-foreground">
            Price data provided by CoinGecko
        </a>
    </p>
);

export default CoinGeckoAttribution;
