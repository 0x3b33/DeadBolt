import { useEffect, useState } from 'react';
import { fetchChart, type ChartPoint, type CoinId } from '@/lib/coingecko';

/** 30-day USD price series for sparklines (cached 30 min, shared across components). */
export const useCoinChart = (id: CoinId) => {
    const [points, setPoints] = useState<ChartPoint[]>([]);
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

    useEffect(() => {
        let alive = true;
        fetchChart(id)
            .then((data) => {
                if (!alive) return;
                setPoints(data);
                setStatus('ready');
            })
            .catch(() => alive && setStatus('error'));
        return () => {
            alive = false;
        };
    }, [id]);

    const first = points[0]?.p;
    const last = points[points.length - 1]?.p;
    const changePct = first && last ? ((last - first) / first) * 100 : null;

    return { points, status, changePct };
};
