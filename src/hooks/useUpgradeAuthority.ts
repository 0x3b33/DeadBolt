import { useEffect, useState } from 'react';
import { useConnection } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { programId } from '@/lib/configAddress';

export type UpgradeAuthorityState =
    | { status: 'loading' }
    | { status: 'error' }
    /** authority === null → `Upgrade Authority: None` (program is immutable). */
    | { status: 'ready'; authority: string | null; programData: string };

/**
 * Reads the program's upgrade authority straight from the BPF Upgradeable Loader accounts:
 *  Program     = [u32 tag=2][32 programdata address]
 *  ProgramData = [u32 tag=3][u64 slot][u8 option][32 authority]
 */
export const useUpgradeAuthority = (): UpgradeAuthorityState => {
    const { connection } = useConnection();
    const [state, setState] = useState<UpgradeAuthorityState>({ status: 'loading' });

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const program = await connection.getAccountInfo(new PublicKey(programId), 'confirmed');
                if (!program || program.data.length < 36 || program.data.readUInt32LE(0) !== 2) throw new Error('Not an upgradeable program');
                const programData = new PublicKey(program.data.subarray(4, 36));
                const pd = await connection.getAccountInfo(programData, { commitment: 'confirmed', dataSlice: { offset: 0, length: 45 } });
                if (!pd || pd.data.length < 13 || pd.data.readUInt32LE(0) !== 3) throw new Error('ProgramData not found');
                const hasAuthority = pd.data[12] === 1 && pd.data.length >= 45;
                const authority = hasAuthority ? new PublicKey(pd.data.subarray(13, 45)).toBase58() : null;
                if (!cancelled) setState({ status: 'ready', authority, programData: programData.toBase58() });
            } catch (e) {
                console.warn('[DeadBolt] upgrade authority lookup failed', e);
                if (!cancelled) setState({ status: 'error' });
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [connection]);

    return state;
};
