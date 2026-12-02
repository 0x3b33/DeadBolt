import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { shortAddress, toRawAmount } from '@/lib/constants';
import { MINT_COINS, type Currency } from '@/lib/coingecko';
import { useFiat } from '@/hooks/useFiat';
import type { TokenHolding, TokenMeta } from '@/lib/deadbolt';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    tokens: TokenHolding[];
    meta: Record<string, TokenMeta>;
    loading?: boolean;
    /** Lock the dialog to a single mint (withdraw). */
    fixedMint?: string;
    confirmLabel: string;
    busy: boolean;
    onConfirm: (token: TokenHolding, rawAmount: string) => Promise<boolean>;
}

export const tokenLabel = (mint: string, meta: Record<string, TokenMeta>) =>
    meta[mint]?.symbol || meta[mint]?.name || shortAddress(mint);

const TokenTransferDialog = ({ open, onOpenChange, title, description, tokens, meta, loading, fixedMint, confirmLabel, busy, onConfirm }: Props) => {
    const [mint, setMint] = useState<string>(fixedMint ?? '');
    const [value, setValue] = useState('');

    useEffect(() => {
        if (!open) return;
        setValue('');
        setMint(fixedMint ?? tokens[0]?.mint ?? '');
    }, [open, fixedMint, tokens]);

    const token = useMemo(() => tokens.find((t) => t.mint === mint), [tokens, mint]);
    const raw = token ? toRawAmount(value, token.decimals) : null;
    const invalid = !token || !raw || raw === '0' || BigInt(raw) > BigInt(token.amountRaw);
    const tooManyDecimals = !!token && !!value && raw === null;

    // Live fiat preview from the shared CoinGecko feed (same prices as the vault cards).
    const { currency, priceOf, format } = useFiat();
    const other: Currency = currency === 'gbp' ? 'usd' : 'gbp';
    const coin = token ? MINT_COINS[token.mint] ?? null : null;
    const amount = Number(value);
    const hasAmount = !!value && Number.isFinite(amount) && amount > 0;
    const fiatMain = coin && hasAmount ? priceOf(coin, currency) : null;
    const fiatOther = coin && hasAmount ? priceOf(coin, other) : null;

    const submit = async () => {
        if (invalid || !token || !raw) return;
        if (await onConfirm(token, raw)) onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="border-border-strong bg-popover sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="font-display text-xl tracking-tight">{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading tokens…
                    </div>
                ) : tokens.length === 0 ? (
                    <p className="rounded-lg border border-border bg-surface-sunken p-4 text-sm text-muted-foreground">
                        No SPL tokens with a balance found in your wallet.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {fixedMint ? (
                            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-sunken px-3 py-2.5 text-sm">
                                <span className="font-medium">{tokenLabel(fixedMint, meta)}</span>
                                <span className="font-mono text-xs text-muted-foreground">{shortAddress(fixedMint, 5)}</span>
                            </div>
                        ) : (
                            <Select value={mint} onValueChange={setMint}>
                                <SelectTrigger className="h-11 border-input bg-surface-sunken">
                                    <SelectValue placeholder="Select a token" />
                                </SelectTrigger>
                                <SelectContent className="border-border-strong bg-popover">
                                    {tokens.map((t) => (
                                        <SelectItem key={t.tokenAccount} value={t.mint}>
                                            <span className="flex w-full items-center gap-3">
                                                <span className="font-medium">{tokenLabel(t.mint, meta)}</span>
                                                <span className="font-mono text-xs text-muted-foreground">{t.uiAmount}</span>
                                            </span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        <div className="relative">
                            <Input
                                inputMode="decimal"
                                placeholder="0.00"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                className="h-12 border-input bg-surface-sunken pr-20 font-mono text-lg"
                            />
                            <button
                                type="button"
                                disabled={!token}
                                onClick={() => token && setValue(token.uiAmount)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-border-strong px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary hover:bg-accent"
                            >
                                Max
                            </button>
                        </div>
                        {hasAmount && token && (
                            <p className="font-mono text-sm tabular-nums text-muted-foreground">
                                {!coin ? (
                                    'No CoinGecko price for this token'
                                ) : fiatMain === null ? (
                                    '≈ …'
                                ) : (
                                    <>
                                        <span className="text-foreground">≈ {format(amount * fiatMain)}</span>
                                        {fiatOther !== null && <span className="ml-1.5">({format(amount * fiatOther, other)})</span>}
                                    </>
                                )}
                            </p>
                        )}
                        <p className={tooManyDecimals ? 'text-xs text-danger' : 'font-mono text-xs text-muted-foreground'}>
                            {tooManyDecimals
                                ? `This token supports up to ${token?.decimals} decimals`
                                : `Available: ${token?.uiAmount ?? '0'} ${token ? tokenLabel(token.mint, meta) : ''}`}
                        </p>
                    </div>
                )}

                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button onClick={submit} disabled={invalid || busy} className="bg-primary text-primary-foreground hover:bg-primary/90">
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default TokenTransferDialog;
