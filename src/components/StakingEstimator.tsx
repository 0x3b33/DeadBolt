import { useState } from 'react';
import FiatValue from './FiatValue';
import { useFiat } from '@/hooks/useFiat';
import { cn } from '@/lib/utils';

/** Assumed JitoSOL staking APY for the preview. Simulation only — vault funds are not staked. */
export const STAKING_APY = 0.065;
const HORIZONS = [1, 3, 5] as const;

/**
 * Year 1's fee is paid up front from the wallet; renewals for years 2..n come out of the vault.
 * Staked balance compounds yearly at the fixed APY. SOL price is held constant.
 */
export const projectVault = (depositSol: number, feeSol: number, years: number, apy = STAKING_APY) => {
    let staked = depositSol;
    let idle = depositSol;
    for (let y = 1; y <= years; y++) {
        if (y > 1) {
            staked = Math.max(0, staked - feeSol);
            idle = Math.max(0, idle - feeSol);
        }
        staked *= 1 + apy;
    }
    return { staked, idle, renewals: years - 1 };
};

const Cell = ({ label, sol, emphasis }: { label: string; sol: number; emphasis?: boolean }) => (
    <div className="rounded-md bg-surface-sunken px-3 py-2.5">
        <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className={cn('mt-1 font-mono text-sm font-semibold tabular-nums', emphasis && 'text-primary')}>{sol.toFixed(3)} SOL</p>
        <FiatValue sol={sol} className="block text-xs text-muted-foreground" />
    </div>
);

const StakingEstimator = ({ depositSol, feeSol }: { depositSol: number; feeSol: number }) => {
    const [years, setYears] = useState<(typeof HORIZONS)[number]>(3);
    const { priceOf } = useFiat();

    const dep = Math.max(0, depositSol);
    const { staked, idle, renewals } = projectVault(dep, feeSol, years);
    const breakEven = feeSol / STAKING_APY;
    const clears = dep >= breakEven;

    const sol = priceOf('solana', 'usd');
    const jito = priceOf('jito-staked-sol', 'usd');
    const jitoRate = sol && jito ? jito / sol : null;

    return (
        <section className="space-y-4 rounded-lg border border-dashed border-primary/35 bg-primary/[0.03] p-4 sm:p-5" aria-labelledby="estimator-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">V2 Staking Preview</p>
                    <h3 id="estimator-title" className="mt-0.5 font-display text-base font-semibold tracking-tight">
                        1-Year / 3-Year / 5-Year Vault Estimator
                    </h3>
                </div>
                <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Coming Soon
                </span>
            </div>

            <div className="flex gap-1 rounded-lg border border-border bg-surface p-1" role="group" aria-label="Projection horizon">
                {HORIZONS.map((h) => (
                    <button
                        key={h}
                        type="button"
                        aria-pressed={years === h}
                        onClick={() => setYears(h)}
                        className={cn(
                            'h-8 flex-1 rounded-md text-[13px] font-medium transition-colors',
                            years === h ? 'bg-surface-raised text-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {h} {h === 1 ? 'Year' : 'Years'}
                    </button>
                ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
                <Cell label="Value today" sol={dep} />
                <Cell label={`Staked · ${years}y @ 6.5%`} sol={staked} emphasis />
                <Cell label={`Unstaked · ${years}y`} sol={idle} />
            </div>

            <div className={cn('rounded-md border px-3 py-2.5 text-xs', clears ? 'border-safe/40 bg-safe/[0.06]' : 'border-border bg-surface-sunken')}>
                <p className="text-foreground/90">
                    <span className="font-semibold">Break-even deposit: </span>
                    <span className="font-mono">{breakEven.toFixed(2)} SOL</span> <FiatValue sol={breakEven} className="text-muted-foreground" />
                </p>
                <p className={cn('mt-0.5', clears ? 'text-safe' : 'text-muted-foreground')}>
                    {clears
                        ? `At this deposit, 6.5% staking yield would cover the ${feeSol} SOL/yr subscription.`
                        : `${(breakEven - dep).toFixed(2)} SOL more and staking yield would cover the ${feeSol} SOL/yr subscription.`}
                </p>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
                Simulation only: vault funds are <span className="text-foreground/80">not staked today</span>. Assumes a constant SOL price, a fixed
                6.5% JitoSOL APY compounded yearly, and {renewals} renewal{renewals === 1 ? '' : 's'} at your locked {feeSol} SOL/yr rate.
                {jitoRate && <> Live rate: 1 JitoSOL = {jitoRate.toFixed(4)} SOL.</>} Not financial advice.
            </p>
        </section>
    );
};

export default StakingEstimator;
