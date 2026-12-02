import { useMemo, useState } from 'react';
import { LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { ExternalLink, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AdminStatGrid from './AdminStatGrid';
import PartnerTierControl from './PartnerTierControl';
import { useDeadBolt } from '@/hooks/useDeadBolt';
import type { ProtocolMonitorData } from '@/hooks/useProtocolMonitor';
import { explorerAddress, shortAddress } from '@/lib/constants';
import type { ConfigView } from '@/lib/vaultTypes';

const sol = (lamports: number, digits = 4) => (lamports / LAMPORTS_PER_SOL).toLocaleString(undefined, { maximumFractionDigits: digits });

interface PartnerRow {
    partner: string;
    vaults: number;
    activeVaults: number;
    lockedLamports: number;
    earnedLamports: number;
    customBps: number | null;
}

const isValidKey = (v: string) => {
    try {
        return !new PublicKey(v.trim()).equals(PublicKey.default);
    } catch {
        return false;
    }
};

/** Tab 3 — partner leaderboard (grouped by vault.partner_wallet) with inline tier controls. */
const PartnersTab = ({ m, config }: { m: ProtocolMonitorData; config: ConfigView }) => {
    const { setPartnerTier, pending } = useDeadBolt();
    const [newPartner, setNewPartner] = useState('');
    const [newPct, setNewPct] = useState('25');

    const rows = useMemo<PartnerRow[]>(() => {
        const map = new Map<string, PartnerRow>();
        const get = (p: string) => {
            let r = map.get(p);
            if (!r) {
                r = { partner: p, vaults: 0, activeVaults: 0, lockedLamports: 0, earnedLamports: m.partnerEarned.get(p) ?? 0, customBps: null };
                map.set(p, r);
            }
            return r;
        };
        for (const v of m.vaults) {
            if (!v.partnerWallet) continue;
            const r = get(v.partnerWallet);
            r.vaults++;
            if (v.status !== 'swept') {
                r.activeVaults++;
                r.lockedLamports += v.balanceLamports;
            }
        }
        // Partners with a custom tier but no referrals yet still appear.
        for (const t of m.tiers) if (t.isActive) get(t.partnerWallet).customBps = t.customBps;
        return [...map.values()].sort((a, b) => b.vaults - a.vaults || b.earnedLamports - a.earnedLamports);
    }, [m.vaults, m.tiers, m.partnerEarned]);

    const totalEarned = rows.reduce((s, r) => s + r.earnedLamports, 0);
    const referred = rows.reduce((s, r) => s + r.vaults, 0);
    const customCount = rows.filter((r) => r.customBps !== null).length;

    const newBps = Math.round(Number(newPct) * 100);
    const newValid = isValidKey(newPartner) && newPct !== '' && newBps >= 0 && newBps <= 10_000;
    const addBusy = newValid && pending === `tier:${newPartner.trim()}`;

    const addTier = async () => {
        if (!newValid) return;
        if (await setPartnerTier(newPartner.trim(), newBps)) {
            setNewPartner('');
            m.reloadTiers();
        }
    };

    const loading = m.vaultsLoading && m.vaults.length === 0;

    return (
        <div className="space-y-6">
            <AdminStatGrid
                loading={loading}
                items={[
                    { label: 'Partners', value: rows.length, hint: `${customCount} on a custom tier` },
                    { label: 'Referred vaults', value: referred, hint: `of ${m.vaults.length} total` },
                    { label: 'Commission paid', value: m.earnedLoading ? '…' : sol(totalEarned, 6), suffix: 'SOL', hint: 'Annual fees only — never rescue fees', tone: 'primary' },
                    { label: 'Default rate', value: `${config.partnerBps / 100}%`, hint: 'Global config.partner_bps' },
                ]}
            />

            <section className="panel overflow-hidden">
                <div className="border-b border-border px-5 py-4 sm:px-6">
                    <h3 className="font-display text-lg font-semibold tracking-tight">Partner leaderboard</h3>
                    <p className="text-xs text-muted-foreground">
                        Commission is each partner wallet's exact balance change in vault-creation and renewal transactions. A custom tier applies to all future fees from
                        that partner's vaults.
                    </p>
                </div>

                {loading ? (
                    <p className="flex items-center justify-center gap-2 px-6 py-10 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Scanning referrals…
                    </p>
                ) : rows.length === 0 ? (
                    <p className="px-6 py-10 text-center text-sm text-muted-foreground">No partner-referred vaults yet.</p>
                ) : (
                    <div className="max-h-[640px] overflow-auto">
                        <Table>
                            <TableHeader className="sticky top-0 z-10 bg-surface">
                                <TableRow>
                                    <TableHead className="w-10">#</TableHead>
                                    <TableHead>Partner</TableHead>
                                    <TableHead className="text-right">Vaults</TableHead>
                                    <TableHead className="text-right">SOL locked</TableHead>
                                    <TableHead className="text-right">Commission earned</TableHead>
                                    <TableHead>Tier</TableHead>
                                    <TableHead className="text-right">Adjust tier</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((r, i) => (
                                    <TableRow key={r.partner}>
                                        <TableCell className="font-mono text-xs text-muted-foreground">{i + 1}</TableCell>
                                        <TableCell>
                                            <a
                                                href={explorerAddress(r.partner)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 font-mono text-xs hover:text-primary"
                                            >
                                                {shortAddress(r.partner, 5)}
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-xs tabular-nums">
                                            {r.vaults}
                                            {r.vaults !== r.activeVaults && <span className="text-muted-foreground"> ({r.activeVaults} live)</span>}
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-xs tabular-nums">{sol(r.lockedLamports)}</TableCell>
                                        <TableCell className="text-right font-mono text-xs tabular-nums">{m.earnedLoading ? '…' : sol(r.earnedLamports, 6)}</TableCell>
                                        <TableCell>
                                            {r.customBps !== null ? (
                                                <span className="whitespace-nowrap rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                                    Custom {r.customBps / 100}%
                                                </span>
                                            ) : (
                                                <span className="whitespace-nowrap rounded-md border border-border bg-surface-sunken px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                                                    Default {config.partnerBps / 100}%
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <PartnerTierControl partner={r.partner} customBps={r.customBps} onChanged={m.reloadTiers} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </section>

            <section className="panel p-5 sm:p-6">
                <h3 className="font-display text-base font-semibold tracking-tight">Set a tier for a new partner</h3>
                <p className="mt-1 text-xs text-muted-foreground">Agree a rate before their first referral. Creates the partner's tier account on-chain (small rent deposit paid by the admin wallet).</p>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        addTier();
                    }}
                    className="mt-4 flex flex-col gap-2 sm:flex-row"
                >
                    <Input
                        value={newPartner}
                        onChange={(e) => setNewPartner(e.target.value)}
                        placeholder="Partner wallet address"
                        className="h-10 flex-1 bg-surface-sunken font-mono text-xs"
                    />
                    <div className="flex gap-2">
                        <div className="relative">
                            <Input
                                value={newPct}
                                onChange={(e) => setNewPct(e.target.value)}
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                aria-label="Commission percent"
                                className="h-10 w-24 bg-surface-sunken pr-7 font-mono text-sm"
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                        </div>
                        <button
                            type="submit"
                            disabled={!newValid || addBusy}
                            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-50"
                        >
                            {addBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Set tier
                        </button>
                    </div>
                </form>
            </section>
        </div>
    );
};

export default PartnersTab;
