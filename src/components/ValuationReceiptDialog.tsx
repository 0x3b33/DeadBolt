import { useState } from 'react';
import { Copy, ExternalLink, FileText, Loader2, Printer } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import CoinGeckoAttribution from './CoinGeckoAttribution';
import { useToast } from '@/hooks/use-toast';
import { coinHistoryUrl, formatFiat, type Currency } from '@/lib/coingecko';
import { IS_MAINNET, explorerTx } from '@/lib/constants';
import {
    DEVNET_NOTE,
    RECEIPT_DISCLAIMER,
    assetValue,
    formatAmount,
    formatUnixUtc,
    formatUtc,
    priceSourceLabel,
    receiptEventLabel,
    receiptToText,
    receiptTotals,
    type ValuationReceipt,
} from '@/lib/valuationReceipt';
import { printReceipt } from '@/lib/printReceipt';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="receipt-row grid grid-cols-[8.5rem_1fr] gap-3 py-1.5 text-sm">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="break-all font-mono text-[12px]">{children}</dd>
    </div>
);

const ValuationReceiptDialog = ({ receipt, onClose }: { receipt: ValuationReceipt | null; onClose: () => void }) => {
    const { toast } = useToast();
    const [printing, setPrinting] = useState(false);

    if (!receipt) return null;
    const r = receipt;
    const totals = receiptTotals(r);
    const money = (v: number | null, c: Currency) => (v === null ? '—' : formatFiat(v, c));
    const hasSeparateTx = r.assets.some((a) => a.signature !== r.signature);
    const usesHistorical = r.assets.some((a) => a.price.source === 'historical');

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(receiptToText(r));
            toast({ title: 'Receipt copied', description: 'Paste it into your records or send it to your accountant.' });
        } catch {
            toast({ title: "Couldn't copy", description: 'Your browser blocked clipboard access. Use Print / Save as PDF instead.', variant: 'destructive' });
        }
    };

    /** Prints a standalone white-page copy of the receipt (hidden iframe), not the dialog itself. */
    const print = async () => {
        setPrinting(true);
        try {
            await printReceipt(r);
        } catch {
            toast({
                title: "Couldn't open the print dialog",
                description: 'Allow pop-ups for this site, or use Copy receipt instead.',
                variant: 'destructive',
            });
        } finally {
            setPrinting(false);
        }
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent id="valuation-receipt" className="max-h-[92vh] max-w-2xl gap-3 overflow-y-auto border-border-strong bg-popover">
                <DialogHeader className="space-y-1">
                    <div className="receipt-no-print mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-primary/15">
                        <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">DeadBolt · {receiptEventLabel(r.kind)}</p>
                    <DialogTitle className="font-display text-xl tracking-tight">Beneficiary Valuation &amp; Tax Receipt</DialogTitle>
                    <DialogDescription>Valuation of every asset swept from this vault. Keep a copy for probate, estate or tax records.</DialogDescription>
                </DialogHeader>

                <dl className="receipt-block divide-y divide-border rounded-lg border border-border bg-surface-sunken px-4 py-1">
                    <Row label="Executed (UTC)">{formatUtc(r.executedAt)}</Row>
                    <Row label="Network">Solana {r.cluster}</Row>
                    <Row label="Vault">{r.vault}</Row>
                    <Row label="Destination">{r.destination}</Row>
                    <Row label="Transaction">
                        <a href={explorerTx(r.signature)} target="_blank" rel="noreferrer" className="hover:text-primary">
                            {r.signature}
                        </a>
                    </Row>
                </dl>

                <div className="receipt-block overflow-x-auto rounded-lg border border-border bg-surface-sunken">
                    <table className="w-full min-w-[34rem] text-left text-[12px]">
                        <thead className="border-b border-border text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                            <tr>
                                <th className="px-3 py-2 font-medium">Asset</th>
                                <th className="px-3 py-2 text-right font-medium">Swept</th>
                                <th className="px-3 py-2 text-right font-medium">Fee</th>
                                <th className="px-3 py-2 text-right font-medium">Received</th>
                                <th className="px-3 py-2 text-right font-medium">USD</th>
                                <th className="px-3 py-2 text-right font-medium">GBP</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border font-mono tabular-nums">
                            {r.assets.map((a) => (
                                <tr key={`${a.signature}:${a.mint ?? 'sol'}`}>
                                    <td className="px-3 py-2 align-top font-body">
                                        <span className="font-semibold">{a.symbol}</span>
                                        <span className="block text-[10px] text-muted-foreground">
                                            {a.price.usd === null
                                                ? 'No CoinGecko price'
                                                : `${formatFiat(a.price.usd, 'usd')} · ${a.price.gbp === null ? '—' : formatFiat(a.price.gbp, 'gbp')}`}
                                        </span>
                                        {a.price.usd !== null && (
                                            <span className="block text-[10px] text-muted-foreground">
                                                {priceSourceLabel(a.price)} · {formatUnixUtc(a.price.at)}
                                            </span>
                                        )}
                                        {a.signature !== r.signature && (
                                            <a
                                                href={explorerTx(a.signature)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="block text-[10px] text-primary hover:underline"
                                            >
                                                Separate sweep tx
                                            </a>
                                        )}
                                    </td>
                                    <td className="px-3 py-2 text-right align-top">{formatAmount(a.gross, a.symbol)}</td>
                                    <td className="px-3 py-2 text-right align-top text-muted-foreground">−{formatAmount(a.fee, a.symbol)}</td>
                                    <td className="px-3 py-2 text-right align-top font-semibold text-safe">{formatAmount(a.net, a.symbol)}</td>
                                    <td className="px-3 py-2 text-right align-top">{money(assetValue(a, 'usd'), 'usd')}</td>
                                    <td className="px-3 py-2 text-right align-top">{money(assetValue(a, 'gbp'), 'gbp')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="receipt-block flex flex-wrap items-end justify-between gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] px-4 py-3">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Total net value received</p>
                        <p className="text-[11px] text-muted-foreground">
                            {r.amountSource === 'on-chain' ? 'Amounts read from confirmed transaction(s)' : 'Estimated from the pre-sweep balance'}
                            {totals.unpriced > 0 && ` · excludes ${totals.unpriced} unpriced asset${totals.unpriced === 1 ? '' : 's'}`}
                        </p>
                    </div>
                    <div className="flex gap-6 font-mono tabular-nums">
                        <div className="text-right">
                            <p className="text-[10px] text-muted-foreground">USD</p>
                            <p className="text-lg font-semibold">{formatFiat(totals.usd, 'usd')}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-[10px] text-muted-foreground">GBP</p>
                            <p className="text-lg font-semibold">{formatFiat(totals.gbp, 'gbp')}</p>
                        </div>
                    </div>
                </div>

                {r.pendingMints.length > 0 && (
                    <p className="receipt-no-print rounded-md border border-warning/40 bg-warning/[0.06] px-3 py-2 text-xs text-warning">
                        {r.pendingMints.length} token{r.pendingMints.length === 1 ? ' is' : 's are'} still in the vault. Use "Sweep" on the vault card, then
                        reopen this receipt to include {r.pendingMints.length === 1 ? 'it' : 'them'}.
                    </p>
                )}

                <div className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
                    {usesHistorical && <p>Historical prices are CoinGecko's nearest data point to the transaction's block time.</p>}
                    {hasSeparateTx && <p>Some tokens were swept in a separate transaction after the main sweep; each is linked above.</p>}
                    <p>{RECEIPT_DISCLAIMER}</p>
                    {!IS_MAINNET && <p className="text-warning">{DEVNET_NOTE}</p>}
                    <p className="flex flex-wrap items-center gap-x-3">
                        <a href={coinHistoryUrl('solana')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                            CoinGecko historical SOL prices <ExternalLink className="h-3 w-3" />
                        </a>
                    </p>
                    <CoinGeckoAttribution />
                </div>

                <div className="receipt-no-print flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={copy}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-4 text-sm font-medium transition hover:bg-accent"
                    >
                        <Copy className="h-4 w-4" /> Copy receipt
                    </button>
                    <button
                        type="button"
                        onClick={print}
                        disabled={printing}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
                    >
                        {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />} Print / Save as PDF
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default ValuationReceiptDialog;
