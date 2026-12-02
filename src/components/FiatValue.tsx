import { useFiat } from '@/hooks/useFiat';
import { cn } from '@/lib/utils';

interface Props {
    sol: number;
    className?: string;
    /** Prefix with "≈" (default true). */
    approx?: boolean;
    suffix?: string;
}

/** Live fiat equivalent of a SOL amount in the user's chosen currency. */
const FiatValue = ({ sol, className, approx = true, suffix }: Props) => {
    const { solToFiat, format, status } = useFiat();
    const value = solToFiat(sol);
    if (value === null) {
        return <span className={cn('text-muted-foreground', className)}>{status === 'error' ? 'Price unavailable' : '≈ …'}</span>;
    }
    return (
        <span className={cn('tabular-nums', className)}>
            {approx && '≈ '}
            {format(value)}
            {suffix}
        </span>
    );
};

export default FiatValue;
