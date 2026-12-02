import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    maxSol: number;
    maxLabel: string;
    confirmLabel: string;
    busy: boolean;
    onConfirm: (sol: number) => Promise<boolean>;
}

const AmountDialog = ({ open, onOpenChange, title, description, maxSol, maxLabel, confirmLabel, busy, onConfirm }: Props) => {
    const [value, setValue] = useState('');
    const amount = Number(value);
    const invalid = !value || !Number.isFinite(amount) || amount <= 0 || amount > maxSol;

    const submit = async () => {
        if (invalid) return;
        const ok = await onConfirm(amount);
        if (ok) {
            setValue('');
            onOpenChange(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="border-border-strong bg-popover sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="font-display text-xl tracking-tight">{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                    <div className="relative">
                        <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            className="h-12 border-input bg-surface-sunken pr-24 font-mono text-lg"
                        />
                        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setValue(String(Math.floor(maxSol * 1e6) / 1e6))}
                                className="rounded-md border border-border-strong px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary hover:bg-accent"
                            >
                                Max
                            </button>
                            <span className="font-mono text-sm text-muted-foreground">SOL</span>
                        </div>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                        {maxLabel}: {maxSol.toFixed(4)} SOL
                    </p>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button
                        onClick={submit}
                        disabled={invalid || busy}
                        className="bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default AmountDialog;
