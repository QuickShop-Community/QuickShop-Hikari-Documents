---
slug: /faq/troubleshooting
sidebar_position: 1
---

# Troubleshooting Guide

This guide covers the most common issues server administrators encounter when running **QuickShop-Hikari** and how to diagnose and resolve them quickly.

---

## Before Asking for Support

When reporting an issue on GitHub or Discord, always gather the following first:

1. **Generate a diagnostic paste**:
   ```text
   /quickshop paste
   ```
   This uploads a sanitized diagnostic report (server version, plugins, `config.yml`, `gui.yml`, privacy logs, and caches) to `pastes.dev` (with automatic local-file fallback if upload fails). If you prefer a local file only, run `/quickshop paste file`.
2. **Check the QuickShop audit logs**:
   Inspect `plugins/QuickShop-Hikari/logs/` for `ShopRemoveLog` and transaction entries with timestamps and reasons.
3. **Check `logs/latest.log`**:
   Look for startup warnings, stacktraces, or economy/protocol errors around the time the issue occurred.

---

## Shops or Shop Signs Disappearing

First, **click the chest** whose sign disappeared:

- **If clicking the chest still opens QuickShop interaction / control panel**: the shop still exists in QuickShop and only the sign block was broken (for example by pistons, explosions, or physics). You can restore the sign without recreating the shop.
- **If the chest is now a normal chest (no longer a shop)**: QuickShop's `deleteShop` removes shop signs while leaving the chest and its items intact.

### Disappearing Right After a Server Restart

Only three built-in mechanisms can automatically delete shops during server startup:

1. **Shop Purger (`purge.enabled` + `purge.at-server-startup`)**
   - Search `latest.log` for `[Shop Purger]`.
   - Shops whose owners exceed `purge.days` without logging in (or are banned when `purge.banned: true`) are removed automatically on startup.
   - **Geyser / Floodgate note**: if Bedrock player UUIDs or `OfflinePlayer#getLastPlayed()` data are inconsistent, active players may be misidentified as inactive.
2. **Ongoing Fee Watcher (`shop.ongoing-fee.enable`)**
   - When enabled, ongoing fees run immediately after startup (`1` tick delay).
   - If the economy plugin has not finished loading balances yet, or a shop owner cannot afford the fee (with `allow-economy-loan: false`), affected shops are deleted and the owner receives an offline `shop-removed-cause-ongoing-fee` notice.
3. **Corrupt Shop Auto-Deletion (`debug.delete-corrupt-shops`)**
   - Search `latest.log` for `Inventory is null` or `Deleting corrupt shop`.
   - Keep `debug.delete-corrupt-shops: false` in production unless you intentionally want QuickShop to delete shops whose container fails to resolve during chunk load.

### Catching Unknown Shop Deletions

If shops still disappear unexpectedly and the cause is unclear, enable deletion stacktrace logging in `config.yml`:

```yaml
debug:
  shop-deletion: true
```

Reload QuickShop (`/qs reload`) and watch the console for `[ShopDeletionDebug]` entries, which print the shop ID, owner, location, thread, and full Java stacktrace of whatever triggered `deleteShop`.

---

## Display Items Missing, Glitched, or ProtocolLib Warnings

### ProtocolLib Deprecation Warning (6.3.0.5+)

Virtual item displays (`shop.display-type: 2`) using **ProtocolLib** are being phased out in favor of **PacketEvents**.

- **Option 1 (Recommended for 1.20+)**: Switch to native Display Entities, which require **no** protocol library:
  ```yaml
  shop:
    display-type: 3
  ```
- **Option 2**: If you specifically need packet-based virtual displays, install **PacketEvents** and set:
  ```yaml
  shop:
    display-type: 2
    display-protocol: packetevents
  ```

### Displays Not Showing

- Confirm `shop.display-items: true` and `shop.display-default: true` in `config.yml`.
- Make sure the block directly above the shop container is not obstructed if using display entities with hitboxes.
- If using `display-auto-despawn`, verify `shop.display-despawn-range` is large enough (note that `display-auto-despawn` is not recommended for performance).

---

## Startup & Compatibility Errors

### `UnsupportedClassVersionError` / Java Version Error

Starting with **QuickShop-Hikari 6.3.0.5**, the entire plugin requires **Java 25 or newer**. Upgrade your server JVM before installing 6.3.0.5+.

### BungeeCord Servers on Paper 26.4+

Due to removed Spigot config accessors in Paper 26.4+, BungeeCord networks must explicitly enable proxy mode in `config.yml`:

```yaml
proxy:
  force-bungeecord: true
```

Standalone servers should leave this set to `false`.

### Outdated Addon / Compatibility Module Errors

Addons and compatibility modules are versioned alongside QuickShop-Hikari. Always update every `Addon-*` and `Compat-*` JAR whenever you upgrade QuickShop-Hikari.

:::note Removed / Disabled Modules (6.3.0.5)
`Compat-VoidChest` was removed, `Compat-UltimateClaims` was disabled, and SilkSpawners support was removed from `ItemMatcherPlus` in 6.3.0.5. Remove old JARs for removed modules from your `plugins/` folder.
:::

---

## Economy & Transaction Failures

### Economy Provider Not Found

- Install **VaultUnlocked** (do **not** install legacy Vault alongside VaultUnlocked) plus a supported economy plugin (such as LiteEco or EssentialsX).
- Check `latest.log` for `Using economy system: ...`. If missing, your economy plugin failed to register with Vault/VaultUnlocked before QuickShop initialized.

### `EconomyTransaction Failed` During Trades

- Check the `last error` printed in the console—QuickShop forwards the exact error returned by your economy plugin.
- If using **tax accounts** (`shop-tax.account`), verify that the configured tax account exists in your economy plugin, or set `shop-tax.account: ""` to burn collected tax instead of depositing it.
- If using **unlimited shops** with benefits, make sure you are on an up-to-date QuickShop-Hikari release.

---

## Players Cannot Create or Use Shops

1. **Missing base permissions**: Grant players `quickshop.player` (for example `/lp group default permission set quickshop.player true`).
2. **Protection plugin conflict**: QuickShop simulates a `BlockBreakEvent` during shop creation (`shop.protection-checking: true`).
   - Enable `dev-mode: true` temporarily to see which listener cancelled the simulated event.
   - Add false-positive listeners to `shop.protection-checking-listener-blacklist` in `config.yml`, or install the matching `Compat-*` module (WorldGuard, GriefPrevention, Residence, Lands, Towny, PlotSquared, etc.).
3. **World or item blacklists**: Check `shop.blacklist-world`, `shop.whitelist-world`, `blacklist`, `shop.blacklist-lores`, and `price-restriction.yml`.

---

## Database & Backup Recovery

### "Database schema version X is newer than supported"

QuickShop refuses to downgrade a database schema automatically to prevent data corruption. Restore the automatic pre-upgrade backup from `plugins/QuickShop-Hikari/backups/` (or your own database backup) before rolling back to an older plugin version.

### Recovering from Backups

- Automatic backups are controlled under `backup-policy` in `config.yml` (`database-upgrade` is enabled by default).
- You can manually export shop data with `/quickshop export` and restore from the console with `/quickshop recovery`.
