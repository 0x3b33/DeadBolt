import { useCallback, useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { ArrowDownToLine, ArrowUpFromLine, Loader2, RefreshCw, Send } from 'lucide-react';
import TokenTransferDialog, { tokenLabel } from './TokenTransferDialog';
import type { VaultTokenValue } from './VaultTotalValue';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import { explorerAddress, shortAddress } from '@/lib/constants';
import type { TokenHolding, TokenMeta } from '@/lib/deadbolt';
import type { VaultView } from '@/lib/vaultTypes';
import { cn } from '@/lib/utils';

interface Props {
    vault: VaultView;
    isOwner: boolean;
    /** Reports the vault's SPL holdings so the card can show a combined fiat total. */
    onHoldings?: (tokens: VaultTokenValue[]) => void;
}

const VaultTokens = ({ vault, isOwner, onHoldings }: Props) => {
    const { publicKey } = useWallet();
    const { readSdk, pending, depositToken, withdrawToken, sweepTokens } = useDeadBolt();

    const [holdings, setHoldings] = useState<TokenHolding[]>([]);
    const [meta, setMeta] = useState<Record<string, TokenMeta>>({});
    const [loading, setLoading] = useState(true);

    const [walletTokens, setWalletTokens] = useState<TokenHolding[]>([]);
    const [walletLoading, setWalletLoading] = useState(false);
    const [dialog, setDialog] = useState<null | { mode: 'deposit' } | { mode: 'withdraw'; mint: string }>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await readSdk.getTokenHoldings(new PublicKey(vault.address));
        const list = (res.data ?? []).filter((t) => t.amountRaw !== '0');
        setHoldings(list);
        if (list.length) {
            const m = await readSdk.getTokenMetadata(list.map((t) => t.mint));
            setMeta((prev) => ({ ...prev, ...m }));
        }
        setLoading(false);
    }, [readSdk, vault.address]);

    // Reload when the vault is swept so atomically-swept tokens disappear straight away.
    useEffect(() => {
        load();
    }, [load, vault.isActive]);

    useEffect(() => {
        onHoldings?.(holdings.map((t) => ({ mint: t.mint, amount: Number(t.uiAmount), symbol: tokenLabel(t.mint, meta) })));
    }, [holdings, meta, onHoldings]);

    const openDeposit = async () => {
        if (!publicKey) return;
        setDialog({ mode: 'deposit' });
        setWalletLoading(true);
        const res = await readSdk.getTokenHoldings(publicKey);
        const list = (res.data ?? []).filter((t) => t.amountRaw !== '0');
        setWalletTokens(list);
        if (list.length) {
            const m = await readSdk.getTokenMetadata(list.map((t) => t.mint));
            setMeta((prev) => ({ ...prev, ...m }));
        }
        setWalletLoading(false);
    };

    const anyBusy = pending?.startsWith(vault.address) ?? false;
    const swept = !vault.isActive && !!vault.sweptTo;

    // Inactive vaults with nothing left: no section at all.
    if (!vault.isActive && !loading && holdings.length === 0) return null;

    const afterTx = async (ok: boolean) => {
        if (ok) await load();
        return ok;
    };

    return (
        <section className="border-t border-border px-5 py-4 sm:px-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">SPL Tokens in Vault</p>
                    {!loading && <span className="font-mono text-xs text-muted-foreground">{holdings.length}</span>}
                    <button onClick={load} disabled={loading} aria-label="Refresh tokens" className="text-muted-foreground hover:text-foreground">
                        <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
                    </button>
                </div>
                {isOwner && vault.isActive && (
                    <button
                        onClick={openDeposit}
                        disabled={anyBusy}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface-raised px-3 text-xs font-medium transition hover:bg-accent disabled:opacity-50"
                    >
                        <ArrowDownToLine className="h-3.5 w-3.5" /> Deposit Token
                    </button>
                )}
            </div>

            {swept && holdings.length > 0 && (
                <p className="mb-3 text-xs text-muted-foreground">
                    Fallback: these tokens didn't fit in the main sweep transaction. They can be swept by anyone to{' '}
                    <span className="font-mono text-foreground">{shortAddress(vault.sweptTo!, 5)}</span> (0.5% rescue fee).
                    Missing token accounts are created automatically.
                </p>
            )}

            {loading && holdings.length === 0 ? (
                <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading tokens…
                </div>
            ) : holdings.length === 0 ? (
                <p className="py-1 text-sm text-muted-foreground">No SPL tokens in this vault yet.</p>
            ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-sunken">
                    {holdings.map((t) => {
                        const sweepBusy = pending === `${vault.address}:sweep:${t.mint}`;
                        return (
                            <li key={t.tokenAccount} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium">{tokenLabel(t.mint, meta)}</p>
                                    <a
                                        href={explorerAddress(t.mint)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="font-mono text-[11px] text-muted-foreground hover:text-primary"
                                    >
                                        {shortAddress(t.mint, 5)}
                                    </a>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="font-mono text-sm tabular-nums">{t.uiAmount}</span>
                                    {isOwner && vault.isActive && (
                                        <button
                                            onClick={() => setDialog({ mode: 'withdraw', mint: t.mint })}
                                            disabled={anyBusy}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong px-2.5 text-xs font-medium transition hover:bg-accent disabled:opacity-50"
                                        >
                                            <ArrowUpFromLine className="h-3.5 w-3.5" /> Withdraw
                                        </button>
                                    )}
                                    {swept && (
                                        <button
                                            onClick={() => sweepTokens(vault, t.mint).then(afterTx)}
                                            disabled={anyBusy || !publicKey}
                                            title={publicKey ? undefined : 'Connect a wallet to pay the network fee'}
                                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-danger px-2.5 text-xs font-semibold text-danger-foreground transition hover:brightness-110 disabled:opacity-50"
                                        >
                                            {sweepBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                            Sweep Remaining Tokens
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            <TokenTransferDialog
                open={dialog?.mode === 'deposit'}
                onOpenChange={(o) => !o && setDialog(null)}
                title="Deposit token"
                description="Move an SPL token from your wallet into this vault. Resets your check-in timer."
                tokens={walletTokens}
                meta={meta}
                loading={walletLoading}
                confirmLabel="Deposit"
                busy={pending === `${vault.address}:tdep`}
                onConfirm={(tok, raw) => depositToken(vault, tok, raw).then(afterTx)}
            />
            <TokenTransferDialog
                open={dialog?.mode === 'withdraw'}
                onOpenChange={(o) => !o && setDialog(null)}
                title="Withdraw token"
                description={`For your protection, all normal withdrawals and vault closures route directly to your immutable Safe Cold Wallet (${shortAddress(vault.safeWallet, 4)}) with 0% protocol fee.`}
                tokens={holdings}
                meta={meta}
                fixedMint={dialog?.mode === 'withdraw' ? dialog.mint : undefined}
                confirmLabel="Withdraw"
                busy={dialog?.mode === 'withdraw' && pending === `${vault.address}:twd:${dialog.mint}`}
                onConfirm={(tok, raw) => withdrawToken(vault, tok.mint, raw).then(afterTx)}
            />
        </section>
    );
};

export default VaultTokens;
