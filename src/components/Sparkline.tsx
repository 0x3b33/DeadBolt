import { useId } from 'react';
import type { ChartPoint } from '@/lib/coingecko';

interface Props {
    points: ChartPoint[];
    width?: number;
    height?: number;
    className?: string;
}

/** Minimal SVG trend line. Colour comes from `currentColor`, so set it with a text-* class. */
const Sparkline = ({ points, width = 120, height = 32, className }: Props) => {
    const gradientId = `spark-${useId().replace(/:/g, '')}`;
    if (points.length < 2) return null;

    const values = points.map((p) => p.p);
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    const x = (i: number) => (i / (points.length - 1)) * width;
    const y = (v: number) => height - 2 - ((v - min) / span) * (height - 4);

    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join(' ');
    const area = `${line} L${width},${height} L0,${height} Z`;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={className} aria-hidden preserveAspectRatio="none">
            <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={area} fill={`url(#${gradientId})`} />
            <path d={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
    );
};

export default Sparkline;
