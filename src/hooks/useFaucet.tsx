import { useCallback, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { useToast } from '@/hooks/use-toast';
import { trackAction } from '@/lib/analytics';
import { DEVNET_FAUCET_URL, IS_TEST_CLUSTER, explorerTx } from '@/lib/constants';

export const FAUCET_AMOUNT_SOL = 1;

/** One-click devnet airdrop to the connected wallet. Only usable on test clusters. */
export const useFaucet = () => {
    const { connection } = useConnection();
    const { publicKey } = useWallet();
    const { toast } = useToast();
    const [requesting, setRequesting] = useState(false);

    const available = IS_TEST_CLUSTER && !!publicKey;

    const request = useCallback(async () => {
        if (!publicKey || !IS_TEST_CLUSTER || requesting) return;
        setRequesting(true);
        try {
            const sig = await connection.requestAirdrop(publicKey, FAUCET_AMOUNT_SOL * LAMPORTS_PER_SOL);
            const latest = await connection.getLatestBlockhash('confirmed');
            const res = await connection.confirmTransaction({ signature: sig, ...latest }, 'confirmed');
            if (res.value.err) throw new Error('Airdrop transaction failed');

            // No amount: the admin "total SOL" deposit stat sums amounts, and faucet SOL isn't a deposit.
            trackAction('faucet', true);
            toast({
                title: `${FAUCET_AMOUNT_SOL} test SOL received`,
                description: (
                    <a href={explorerTx(sig)} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                        View on Solscan
                    </a>
                ),
            });
        } catch (error) {
            console.error('[DeadBolt faucet]', error);
            trackAction('faucet', false, { error });
            toast({
                title: "Faucet didn't send SOL",
                description: (
                    <span>
                        The devnet faucet is rate-limited and may be busy. Try again in a minute, or use{' '}
                        <a href={DEVNET_FAUCET_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                            faucet.solana.com
                        </a>
                        .
                    </span>
                ),
                variant: 'destructive',
            });
        } finally {
            setRequesting(false);
        }
    }, [connection, publicKey, requesting, toast]);

    return { available, requesting, request };
};
