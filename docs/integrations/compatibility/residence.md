---
slug: /compat-modules/residence
---
# Residence

:::info

Can't find where to download the JAR? [Click here](../faq/where-addons-compacts-at).

:::

This module added [Residence](https://www.spigotmc.org/resources/residence-1-7-10-up-to-1-19.11480/) supports.

## How does it work?

This module registers the `quickshop-create` and `quickshop-trade` flags into your Residence flags registry (with support for per-player flags, inherited subzone flags, and group-specific world flags).  
You can use them to control player permissions in your residence.

Since **6.3.0.6**, you can also enable an optional `quickshop-remove` flag (`enable-remove-flag: true`) that allows permitted players to remove shops inside a Residence without granting shop editing or inventory access, as well as automatic shop cleanup when a Residence rental ends or a Residence is deleted.

This module also lets residence owners take full control of all shops inside their residences.

## Configuration

```yaml
# Should we prevent the creation of a shop or trade with a shop outside Residence's area?
whitelist-mode: false
# Allow residence owner grant all shops full-control permission in their claim.
allow-permission-override: true
# Automatically remove tenant shops when a Residence rental ends (preserves landlord and subzone shops).
delete-shops-on-rent-end: false
# Automatically remove shops (including in subzones) when a Residence is deleted.
delete-shops-on-residence-delete: false
# Register the optional quickshop-remove Residence flag.
enable-remove-flag: false
```
