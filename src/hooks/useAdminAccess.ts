import { useWallet } from '@solana/wallet-adapter-react';
import { useDeadBolt } from '@/hooks/useDeadBolt';

/**
 * Admin gating follows the on-chain config: only the wallet stored in `config.admin`
 * (currently the deployer) can open /admin and see the Admin link. If the admin role is
 * ever transferred via update_config, access moves with it automatically.
 */
export const useAdminAccess = () => {
    const { publicKey } = useWallet();
    const { config, configStatus } = useDeadBolt();

    const isAdmin = !!publicKey && configStatus === 'ready' && !!config && config.admin === publicKey.toBase58();

    return { isAdmin, showAdminLink: isAdmin };
};
