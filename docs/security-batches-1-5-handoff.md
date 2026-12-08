# Security Batches 1–5 Handoff (for Pyro review)

Repository: `jrdbacosta/DeadBolt`  
Sync commit: `6834e09` (main)

## Scope covered

- **#4 [H-01]**: PartnerTier PDA scoped by config (`["partner", config, partner]`) across program + SDK/UI + tests.
- **#5 [H-02]**: `platform_treasury` system-wallet validation in `initialize_config`/`update_config`.
- **#6 [M-01]** + **#7 [M-02]**: full multi-year renewal accrual and enforced renewal collection before `check_in` / `owner_withdraw`.
- **#8 [M-03]**: reject program-owned/vault-PDA treasury targets.
- **#9 [M-04]**: `create_vault` fee slippage bounds (`max_annual_fee_lamports`, `max_rescue_fee_bps`) wired from UI/SDK.
- **#10 [M-05]**: permissionless `sweep_tokens` after expiry; allowlist still enforced for non-expired swept vaults.
- **#11 [L-01]**: sub-rent dust handling for lamport fee splits in `create_vault`.
- **#12 [L-02]**: canonical ATA enforcement for `sweep_tokens` recipient account.

## Key files changed

- `contracts/programs/workspace/src/lib.rs`
- `contracts/tests/workspace.ts`
- `src/lib/deadbolt.ts`
- `src/lib/atomicSweep.ts`
- `src/lib/partnerTiers.ts`
- `src/lib/vaultTypes.ts`
- `src/hooks/useDeadBolt.tsx`
- `src/components/CreateVaultForm.tsx`
- `src/idl/deadboltIDL.json`
- `src/idl/deadboltTypes.ts`
- `contracts/target/idl/workspace.json`
- `contracts/target/types/workspace.ts`

## Validation run in CI shell/session

- `cargo check` (program) ✅
- `npm run build` (frontend) ✅

## Manual follow-up still required

1. Run `anchor test` in Codespaces (Anchor CLI/toolchain unavailable in this shell).
2. Build/deploy fresh `workspace.so` in Codespaces/devnet flow.
3. Upgrade via Deadbolt `/admin` using upgrade authority wallet.
