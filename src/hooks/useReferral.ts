import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PublicKey } from '@solana/web3.js';

const STORAGE_KEY = 'deadbolt:ref';
const LEGACY_KEY = 'sentinel:ref';

const toValidKey = (value: string | null): string | null => {
    if (!value) return null;
    try {
        return new PublicKey(value.trim()).toBase58();
    } catch {
        return null;
    }
};

/** Reads `?ref=ADDRESS` from the URL and persists it so it survives navigation. */
export const useReferral = () => {
    const [params] = useSearchParams();
    const [referrer, setReferrer] = useState<string | null>(() =>
        toValidKey(localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_KEY)),
    );

    useEffect(() => {
        const fromUrl = toValidKey(params.get('ref'));
        if (fromUrl) {
            localStorage.setItem(STORAGE_KEY, fromUrl);
            setReferrer(fromUrl);
        }
    }, [params]);

    const clear = () => {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LEGACY_KEY);
        setReferrer(null);
    };

    return { referrer, clear };
};
