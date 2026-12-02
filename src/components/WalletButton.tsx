import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { Copy, LogOut, Wallet, ChevronDown, Droplets } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { shortAddress } from '@/lib/constants';
import { FAUCET_AMOUNT_SOL, useFaucet } from '@/hooks/useFaucet';

const WalletButton = () => {
    const { publicKey, wallet, disconnect, connecting } = useWallet();
    const { setVisible } = useWalletModal();
    const { toast } = useToast();
    const faucet = useFaucet();

    if (!publicKey) {
        return (
            <button
                onClick={() => setVisible(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-all duration-200 hover:brightness-110 active:scale-[0.98]"
            >
                <Wallet className="h-4 w-4" />
                {connecting ? 'Connecting…' : 'Connect Wallet'}
            </button>
        );
    }

    const addr = publicKey.toBase58();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button className="inline-flex h-10 items-center gap-2.5 rounded-lg border border-border-strong bg-surface-raised px-3 text-sm font-medium transition-colors hover:bg-accent">
                    {wallet?.adapter.icon && <img src={wallet.adapter.icon} alt="" className="h-5 w-5 rounded" />}
                    <span className="font-mono text-[13px]">{shortAddress(addr)}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 border-border-strong bg-popover">
                <DropdownMenuItem
                    onClick={() => {
                        navigator.clipboard.writeText(addr);
                        toast({ title: 'Address copied' });
                    }}
                >
                    <Copy className="mr-2 h-4 w-4" /> Copy address
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setVisible(true)}>
                    <Wallet className="mr-2 h-4 w-4" /> Change wallet
                </DropdownMenuItem>
                {faucet.available && (
                    <DropdownMenuItem onClick={faucet.request} disabled={faucet.requesting}>
                        <Droplets className="mr-2 h-4 w-4" />
                        {faucet.requesting ? 'Requesting…' : `Get ${FAUCET_AMOUNT_SOL} test SOL`}
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => disconnect()} className="text-danger focus:text-danger">
                    <LogOut className="mr-2 h-4 w-4" /> Disconnect
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default WalletButton;
