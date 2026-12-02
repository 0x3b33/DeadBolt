/**
 * Prints the Beneficiary Valuation & Tax Receipt as a self-contained, white-background HTML document
 * inside a hidden iframe. Nothing from the app (dialog portal, overlay, dark theme) is involved, so the
 * browser lays out exactly one compact A4/Letter page: no blank pages and no hidden parents.
 */
import { coinHistoryUrl, formatFiat, type Currency } from './coingecko';
import { IS_MAINNET, explorerTx } from './constants';
import {
    DEVNET_NOTE,
    RECEIPT_DISCLAIMER,
    assetValue,
    formatAmount,
    formatUnixUtc,
    formatUtc,
    priceSourceLabel,
    receiptEventLabel,
    receiptTotals,
    type ValuationReceipt,
} from './valuationReceipt';

const esc = (v: unknown) =>
    String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

/** Reads a design token (HSL triplet) from index.css so the print palette stays in the design system. */
const token = (name: string, fallback: string) => {
    if (typeof document === 'undefined') return fallback;
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v ? `hsl(${v})` : fallback;
};

const money = (v: number | null, c: Currency) => (v === null ? '—' : formatFiat(v, c));

export const receiptToHtml = (r: ValuationReceipt): string => {
    const paper = token('--print-paper', '#ffffff');
    const ink = token('--print-ink', '#111111');
    const rule = token('--print-rule', '#d4d4d4');
    const totals = receiptTotals(r);
    const usesHistorical = r.assets.some((a) => a.price.source === 'historical');
    const hasSeparateTx = r.assets.some((a) => a.signature !== r.signature);
    const txUrl = explorerTx(r.signature);

    const rows = r.assets
        .map((a) => {
            const unit =
                a.price.usd === null
                    ? 'No CoinGecko price'
                    : `${formatFiat(a.price.usd, 'usd')} · ${a.price.gbp === null ? '—' : formatFiat(a.price.gbp, 'gbp')}`;
            const source = a.price.usd === null ? '' : `<div class="sub">${esc(priceSourceLabel(a.price))} · ${esc(formatUnixUtc(a.price.at))}</div>`;
            const sep = a.signature !== r.signature ? `<div class="sub mono">Separate tx: ${esc(a.signature)}</div>` : '';
            const mint = a.mint ? `<div class="sub mono">${esc(a.mint)}</div>` : '';
            return `<tr>
  <td><strong>${esc(a.symbol)}</strong>${mint}<div class="sub">${esc(unit)}</div>${source}${sep}</td>
  <td class="num">${esc(formatAmount(a.gross, a.symbol))}</td>
  <td class="num muted">−${esc(formatAmount(a.fee, a.symbol))}</td>
  <td class="num"><strong>${esc(formatAmount(a.net, a.symbol))}</strong></td>
  <td class="num">${esc(money(assetValue(a, 'usd'), 'usd'))}</td>
  <td class="num">${esc(money(assetValue(a, 'gbp'), 'gbp'))}</td>
</tr>`;
        })
        .join('');

    const notes = [
        r.pendingMints.length
            ? `${r.pendingMints.length} token${r.pendingMints.length === 1 ? ' was' : 's were'} still in the vault when this receipt was generated and ${r.pendingMints.length === 1 ? 'is' : 'are'} not included.`
            : '',
        usesHistorical ? "Historical prices are CoinGecko's nearest data point to the transaction's block time." : '',
        hasSeparateTx ? 'Some tokens were swept in a separate transaction after the main sweep; each is listed above.' : '',
        RECEIPT_DISCLAIMER,
        IS_MAINNET ? '' : DEVNET_NOTE,
    ]
        .filter(Boolean)
        .map((n) => `<p>${esc(n)}</p>`)
        .join('');

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>DeadBolt Valuation Receipt ${esc(r.signature.slice(0, 8))}</title>
<style>
  @page { size: auto; margin: 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; background: ${paper}; color: ${ink}; }
  body { font: 10.5px/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; word-break: break-all; }
  .muted, .sub { color: color-mix(in srgb, ${ink} 62%, ${paper}); }
  .sub { font-size: 8.5px; margin-top: 1px; }
  header { border-bottom: 2px solid ${ink}; padding-bottom: 8px; margin-bottom: 10px; }
  .eyebrow { font-size: 8.5px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
  h1 { font-size: 18px; letter-spacing: -.01em; margin: 3px 0 2px; }
  header p { margin: 0; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  .meta th { width: 26%; text-align: left; font-weight: 500; padding: 3px 8px 3px 0; vertical-align: top; }
  .meta td { padding: 3px 0; vertical-align: top; }
  .meta tr + tr th, .meta tr + tr td { border-top: 1px solid ${rule}; }
  .assets { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .assets th { font-size: 8px; letter-spacing: .1em; text-transform: uppercase; font-weight: 600; text-align: left; padding: 5px 4px; border-bottom: 1.5px solid ${ink}; }
  .assets td { padding: 5px 4px; border-bottom: 1px solid ${rule}; vertical-align: top; }
  .assets th:first-child { width: 28%; }
  .num { text-align: right !important; font-variant-numeric: tabular-nums; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  .assets td.num { word-break: break-word; }
  tr { break-inside: avoid; }
  .total { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border: 1.5px solid ${ink}; padding: 8px 10px; margin-top: 10px; break-inside: avoid; }
  .total .label { font-size: 8.5px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
  .total .figs { display: flex; gap: 20px; }
  .total .fig { text-align: right; }
  .total .fig b { display: block; font-size: 15px; }
  .notes { margin-top: 10px; font-size: 8.5px; }
  .notes p { margin: 0 0 3px; }
  .links { margin-top: 8px; font-size: 8.5px; border-top: 1px solid ${rule}; padding-top: 6px; }
  .links p { margin: 0 0 2px; }
  a { color: ${ink}; }
</style>
</head>
<body>
<header>
  <div class="eyebrow">DeadBolt · ${esc(receiptEventLabel(r.kind))}</div>
  <h1>Beneficiary Valuation &amp; Tax Receipt</h1>
  <p class="muted">Valuation of every asset swept from this vault, for probate, estate or tax records.</p>
</header>

<table class="meta">
  <tr><th>Executed (UTC)</th><td class="mono">${esc(formatUtc(r.executedAt))}</td></tr>
  <tr><th>Network</th><td>Solana ${esc(r.cluster)}</td></tr>
  <tr><th>Vault</th><td class="mono">${esc(r.vault)}</td></tr>
  <tr><th>Destination wallet</th><td class="mono">${esc(r.destination)}</td></tr>
  <tr><th>Transaction signature</th><td class="mono">${esc(r.signature)}</td></tr>
  <tr><th>Amounts</th><td>${r.amountSource === 'on-chain' ? 'Read from confirmed transaction(s)' : 'Estimated from the pre-sweep balance'}</td></tr>
</table>

<table class="assets">
  <thead><tr><th>Asset</th><th class="num">Swept</th><th class="num">Fee</th><th class="num">Received</th><th class="num">USD</th><th class="num">GBP</th></tr></thead>
  <tbody>${rows}</tbody>
</table>

<div class="total">
  <div>
    <div class="label">Total net value received</div>
    ${totals.unpriced ? `<div class="sub">Excludes ${totals.unpriced} unpriced asset${totals.unpriced === 1 ? '' : 's'}</div>` : ''}
  </div>
  <div class="figs">
    <div class="fig"><span class="muted">USD</span><b class="num">${esc(formatFiat(totals.usd, 'usd'))}</b></div>
    <div class="fig"><span class="muted">GBP</span><b class="num">${esc(formatFiat(totals.gbp, 'gbp'))}</b></div>
  </div>
</div>

<div class="notes">${notes}</div>

<div class="links">
  <p>Transaction record: <a class="mono" href="${esc(txUrl)}">${esc(txUrl)}</a></p>
  <p>CoinGecko historical SOL prices: <a class="mono" href="${esc(coinHistoryUrl('solana'))}">${esc(coinHistoryUrl('solana'))}</a></p>
  <p>Price data provided by CoinGecko (<a href="https://www.coingecko.com">https://www.coingecko.com</a>). Printed ${esc(formatUtc(new Date().toISOString()))}.</p>
</div>
</body>
</html>`;
};

/** Fallback for browsers that refuse to print from an iframe: a popup window. */
const printViaWindow = (html: string) => {
    const win = window.open('', '_blank', 'width=820,height=1000');
    if (!win) throw new Error('Popup blocked');
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.onafterprint = () => win.close();
    const go = () => {
        win.focus();
        win.print();
    };
    if (win.document.readyState === 'complete') setTimeout(go, 50);
    else win.onload = go;
};

/** Renders the receipt into a hidden iframe and opens the print dialog once it has loaded. */
export const printReceipt = (r: ValuationReceipt): Promise<void> =>
    new Promise((resolve, reject) => {
        const html = receiptToHtml(r);
        const frame = document.createElement('iframe');
        frame.setAttribute('aria-hidden', 'true');
        frame.tabIndex = -1;
        // Off-screen but still laid out (display:none iframes print blank in some browsers).
        Object.assign(frame.style, {
            position: 'fixed',
            right: '0',
            bottom: '0',
            width: '0',
            height: '0',
            border: '0',
            opacity: '0',
            pointerEvents: 'none',
        });

        let finished = false;
        const cleanup = () => {
            if (finished) return;
            finished = true;
            setTimeout(() => frame.remove(), 1000);
            resolve();
        };

        frame.onload = async () => {
            const win = frame.contentWindow;
            try {
                if (!win) throw new Error('Print frame unavailable');
                await win.document.fonts?.ready;
                win.addEventListener('afterprint', cleanup);
                win.focus();
                win.print();
                // Some browsers return from print() immediately and never fire afterprint.
                setTimeout(cleanup, 60_000);
            } catch (e) {
                frame.remove();
                try {
                    printViaWindow(html);
                    finished = true;
                    resolve();
                } catch {
                    reject(e);
                }
            }
        };

        frame.srcdoc = html;
        document.body.appendChild(frame);
    });
