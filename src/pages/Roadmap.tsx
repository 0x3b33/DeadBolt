import { useEffect } from 'react';
import { motion } from 'framer-motion';
import Layout from '@/components/Layout';
import RichText from '@/components/RichText';
import ProgramImmutabilityBadge from '@/components/ProgramImmutabilityBadge';
import { EXECUTIVE_SUMMARY, LITEPAPER_HERO, LITEPAPER_TITLE, PHASES, PILLARS, ROADMAP_WEEKS } from '@/lib/roadmapContent';

const ease = [0.4, 0, 0.2, 1] as const;

const reveal = {
    initial: { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-60px' },
};

const Roadmap = () => {
    useEffect(() => {
        document.title = 'Litepaper & Roadmap — DeadBolt';
        return () => {
            document.title = 'DeadBolt — Your Keys. Your Exit Plan.';
        };
    }, []);

    return (
        <Layout>
            {/* Title */}
            <section className="relative overflow-hidden">
                <div className="hairline-grid pointer-events-none absolute inset-0" aria-hidden />
                <div className="container relative py-14 md:py-20">
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.5, ease }}
                        className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground"
                    >
                        Litepaper &amp; Roadmap
                    </motion.p>
                    <motion.h1
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease, delay: 0.05 }}
                        className="mt-3 max-w-4xl font-display text-4xl font-semibold leading-[1.06] tracking-[-0.025em] sm:text-5xl md:text-6xl"
                    >
                        {LITEPAPER_TITLE.lead} <span className="text-primary">{LITEPAPER_TITLE.accent}</span>
                    </motion.h1>
                    <motion.p
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease, delay: 0.12 }}
                        className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg"
                    >
                        <RichText text={LITEPAPER_HERO} />
                    </motion.p>
                </div>
            </section>

            {/* Executive summary */}
            <section className="container pb-14 md:pb-20">
                <motion.div
                    {...reveal}
                    transition={{ duration: 0.5, ease }}
                    className="grid gap-6 border-t border-border pt-8 md:grid-cols-[220px_1fr] md:gap-12"
                >
                    <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">Executive Summary</h2>
                    <p className="max-w-3xl text-lg leading-relaxed text-foreground/90 md:text-xl">{EXECUTIVE_SUMMARY}</p>
                </motion.div>
            </section>

            {/* Pillars */}
            <section className="container pb-16 md:pb-24">
                <div className="grid gap-6 border-t border-border pt-8 md:grid-cols-[220px_1fr] md:gap-12">
                    <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
                        Core Product Pillars &amp; Radical Transparency
                    </h2>
                    <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
                        {PILLARS.map((p, i) => (
                            <motion.li
                                key={p.title}
                                {...reveal}
                                transition={{ duration: 0.45, ease, delay: i * 0.05 }}
                                className={`flex flex-col gap-3 bg-surface p-6 sm:p-7 ${i === PILLARS.length - 1 ? 'sm:col-span-2' : ''}`}
                            >
                                <span className="font-mono text-xs text-primary">0{i + 1}</span>
                                <h3 className="font-display text-lg font-semibold tracking-tight">{p.title}</h3>
                                <p className="text-sm leading-relaxed text-muted-foreground">
                                    <RichText text={p.body} />
                                </p>
                            </motion.li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* Phased roadmap */}
            <section id="roadmap" className="container scroll-mt-24 pb-20 md:pb-28">
                <div className="grid gap-6 border-t border-border pt-8 md:grid-cols-[220px_1fr] md:gap-12">
                    <div>
                        <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
                            Staged Execution Roadmap
                        </h2>
                        <p className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em]">
                            {ROADMAP_WEEKS} weeks<span className="text-primary">.</span>
                        </p>
                        <ProgramImmutabilityBadge className="mt-6" />
                    </div>

                    <ol className="relative">
                        <span className="absolute bottom-2 left-[7px] top-2 w-px bg-border-strong" aria-hidden />
                        {PHASES.map((ph, i) => (
                            <motion.li
                                key={ph.phase}
                                {...reveal}
                                transition={{ duration: 0.5, ease, delay: 0.05 }}
                                className="relative pb-12 pl-10 last:pb-0"
                            >
                                <span
                                    className={`absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border-2 ${
                                        i === 0 ? 'border-primary bg-primary' : 'border-border-strong bg-background'
                                    }`}
                                    aria-hidden
                                />
                                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                    <span className="font-mono text-xs uppercase tracking-[0.16em] text-primary">{ph.phase}</span>
                                    <span className="font-mono text-xs text-muted-foreground">{ph.weeks}</span>
                                </div>
                                <h3 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.015em]">{ph.title}</h3>
                                <ul className="mt-5 space-y-3">
                                    {ph.items.map((item, j) => (
                                        <li key={j} className="flex gap-3 text-[15px] leading-relaxed text-muted-foreground">
                                            <span className="mt-[0.7em] h-px w-3 shrink-0 bg-primary/70" aria-hidden />
                                            <span>
                                                <RichText text={item} />
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </motion.li>
                        ))}
                    </ol>
                </div>
            </section>
        </Layout>
    );
};

export default Roadmap;
