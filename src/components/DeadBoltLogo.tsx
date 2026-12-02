/** DeadBolt mark: a lock body with the bolt thrown out to the side. */
const DeadBoltLogo = ({ className = 'h-7 w-7' }: { className?: string }) => (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
        <rect x="3" y="5" width="18" height="22" rx="3.5" stroke="hsl(var(--primary))" strokeWidth="1.8" />
        <circle cx="12" cy="13.5" r="2.6" stroke="hsl(var(--primary))" strokeWidth="1.8" />
        <path d="M12 16.1v4.4" stroke="hsl(var(--primary))" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="21" y="12.6" width="8.5" height="6.8" rx="1.4" fill="hsl(var(--primary))" />
    </svg>
);

export default DeadBoltLogo;
