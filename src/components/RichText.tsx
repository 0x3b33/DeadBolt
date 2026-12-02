import { Fragment } from 'react';

/** Renders a string with minimal inline markup: **bold** and `code`. */
const RichText = ({ text }: { text: string }) => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    return (
        <>
            {parts.map((part, i) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                    return (
                        <strong key={i} className="font-semibold text-foreground">
                            {renderCode(part.slice(2, -2))}
                        </strong>
                    );
                }
                if (part.startsWith('`') && part.endsWith('`')) {
                    return <Code key={i}>{part.slice(1, -1)}</Code>;
                }
                return <Fragment key={i}>{part}</Fragment>;
            })}
        </>
    );
};

const Code = ({ children }: { children: string }) => (
    <code className="rounded border border-border bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.85em] text-primary">
        {children}
    </code>
);

/** Allows `code` nested inside **bold**. */
const renderCode = (text: string) =>
    text.split(/(`[^`]+`)/g).filter(Boolean).map((p, i) =>
        p.startsWith('`') && p.endsWith('`') ? <Code key={i}>{p.slice(1, -1)}</Code> : <Fragment key={i}>{p}</Fragment>,
    );

export default RichText;
