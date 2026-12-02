import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SiteAnalytics } from '@/lib/analytics';

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Daily pageviews vs unique visitors. */
const TrafficTrendChart = ({ daily }: { daily: SiteAnalytics['daily'] }) => (
    <div className="h-64 rounded-xl border border-border bg-surface p-4">
        <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                    <linearGradient id="traffic-views" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                </defs>
                <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                    dataKey="day"
                    tickFormatter={fmtDay}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={24}
                />
                <YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                    labelFormatter={(v) => fmtDay(String(v))}
                    contentStyle={{
                        background: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border-strong))',
                        borderRadius: 8,
                        fontSize: 12,
                        color: 'hsl(var(--foreground))',
                    }}
                />
                <Area type="monotone" dataKey="views" name="Pageviews" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#traffic-views)" />
                <Area type="monotone" dataKey="visitors" name="Visitors" stroke="hsl(var(--safe))" strokeWidth={1.5} fill="transparent" />
            </AreaChart>
        </ResponsiveContainer>
    </div>
);

export default TrafficTrendChart;
