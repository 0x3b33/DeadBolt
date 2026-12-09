# Phage Security Remediation Report

Date: 2026-12-09

## Scope

- Private source: `jrdbacosta/noah-6af748f20f0fdce9c2a7b4c7-wwi3`
- Public source: `jrdbacosta/DeadBolt`
- Contract: `contracts/programs/workspace/src/lib.rs`
- Audit basis: `2026-12-deadbolt-ai.pdf`
- Audit commit: `6fadf4a3e6a8e0aa79e7b06a9120c5d1eb24f154`

## Remediation Summary

| Finding | Status | Remediation |
|---|---|---|
| H-01 PartnerTier config scope | Applied | Partner PDA seeds include `config.key()` across tier creation, clearing, vault creation, and partner-rate lookup. |
| H-02 platform treasury validation | Applied | Treasury updates verify the account is system-owned, non-executable, and data-empty. |
| M-01 Renewal fee collection | Applied | Full elapsed-period accrual was retained. `check_in` and `update_timeout` can top up renewal SOL from the owner, while exits remain non-blocking. |
| M-02 Multi-year renewal accrual | Applied | Renewal processing accrues every elapsed annual period rather than resetting or forgiving overdue periods. |
| M-03 Lamport transfer defense | Applied | `move_lamports` now skips zero amounts and same-account transfers. |
| M-04 Fee slippage bounds | Applied | `create_vault` accepts and enforces annual-fee and rescue-fee maximums; frontend calls pass displayed fee bounds. |
| M-05 Permissionless expired sweep | Applied | Expired vaults allow any caller to call `sweep_tokens`; active swept vaults retain the owner/safe/backup/admin allowlist. |
| L-01 Sub-rent dust transfers | Applied | `move_lamports` waives transfers that would leave a recipient below rent exemption; zero and same-account transfers are no-ops. |
| L-02 Canonical sweep recipient ATA | Applied | `recipient_token_account` uses Anchor associated-token constraints for mint and `recipient_owner`. |

## M-01 Exit-Blocking Rules

The implementation distinguishes interactive renewal operations from exits:

- `check_in` and `update_timeout` debit the vault where possible and may debit the owner for the remaining full renewal.
- `check_in` and `update_timeout` revert only when neither the vault nor owner can fund the complete renewal.
- `owner_withdraw`, `owner_withdraw_token`, and `close_vault` collect whatever renewal fee is available without blocking because no SOL or only insufficient SOL exists.
- `trigger_kill_switch`, `claim_expired_vault`, and `sweep_tokens` are not gated by renewal debt.

## H-02 Treasury Rule

Treasury validation requires all of the following:

- Owner is `anchor_lang::system_program::ID`
- Account is not executable
- Account data is empty

## L-01 / M-03 Transfer Behavior

`move_lamports` returns `Ok(())` when:

- `amount == 0`
- `from.key() == to.key()`
- The destination would remain below its rent-exempt minimum after the transfer

This prevents dust-only transfers from bricking fee splits or sweeps. Sweep recipient state is still recorded independently.

## V1 Mainnet Freeze

Before deploying to mainnet, DeadBolt V1 should be frozen and upgrade authority should be revoked or otherwise made unable to alter the deployed V1 program. No further V1 upgrade authority or administrative mutation should permit changing V1 behavior after the freeze. V2 should be implemented as a new version with migration and upgrade paths rather than changing frozen V1 rules.

## Build / Validation

- `cargo check`: passed for private and public contract copies.
- `npm run build`: passed for private and public frontends.
- Fresh SBF: rebuilt with `cargo-build-sbf --tools-version v1.58`.
- Private SBF SHA-256: `3ba768d9ed96efbdd6ba16d7abd850126209ba720b84fb2f0f91cc832e8204a7`
- Private SBF path: `contracts/target/deploy/workspace.so`
- LiteSVM test execution could not start because the newly rebuilt SBPF binary was rejected by the local LiteSVM loader. The local Anchor/Solana CLI download endpoint was also unavailable, so `anchor test` could not complete in this environment.
