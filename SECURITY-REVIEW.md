# DeadBolt Security Review (2026-12-07)

## Summary Table

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | contracts/programs/workspace/src/lib.rs | 570-621, 1056-1066, 1096-1111, 1162-1189 | `close_vault` can orphan SPL tokens after owner-key loss (no safe-wallet recovery path for closed-but-unswept token balances) | 10/10 |
| 2 | 🔴 CRITICAL | src/components/Faq.tsx, src/lib/programStorage.ts | 23-41; 20-45, 64-104 | Retained upgrade authority can replace program logic and bypass all current invariants | 10/10 |
| 3 | 🟡 MEDIUM | .github/workflows/build-program.yml | 19-24, 34-36, 83-94 | Build pipeline uses `curl | sh` installer without pinned integrity verification (supply-chain risk) | 9/10 |

## Details

### 1) `close_vault` can orphan SPL tokens after owner-key loss
- **Impacted code:** `close_vault` sets `is_active = false` and preserves `swept_to = None`; `sweep_tokens` requires `swept_to.is_some()`; `owner_withdraw_token` requires owner signer.
- **Risk:** If owner key is lost/compromised after close, tokens left behind can become irrecoverable.
- **Suggested fix:** Add explicit safe-wallet token recovery for closed vaults (or set/handle a close state allowing safe-wallet rescue flow without owner signer).

### 2) Upgrade authority trust assumption is still central
- **Impacted code/docs:** UI language currently implies stronger immutability than is true while upgrade authority remains active.
- **Risk:** Compromised upgrade authority can deploy malicious logic under same program ID and drain funds.
- **Suggested fix:** Finalize program (`--final`) or move upgrades behind hardened multisig + delay + transparent verification policy.

### 3) CI supply-chain hardening
- **Impacted workflow:** SBPF build workflow installs toolchain from remote script execution.
- **Risk:** Installer endpoint/toolchain compromise can produce untrusted binaries.
- **Suggested fix:** Pin action SHAs, avoid `curl | sh`, verify checksums/signatures of downloaded toolchain, and preserve reproducible build metadata.

## Clean Areas Checked
- Closed-vault ID retirement dust-bypass pattern (`lamports()==0` marker test) was removed in the on-chain check path.
- Seed/ownership constraints for core vault PDAs looked consistent in reviewed instructions.
- No committed private keys or obvious plaintext secrets were found in reviewed repository paths.

