# Feature: On-Chain Weapon NFTs

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

Weapons in MoveShot are on-chain Move resources (NFTs) that players truly own. There are 5 weapon types: Pistol, Shotgun, Sniper, Rocket Launcher, and SMG. Each weapon can have cosmetic skins across 5 rarity tiers, but skins are purely visual and provide zero gameplay advantage. In-match weapon pickups always use default stats -- the equipped skin only changes the sprite rendering. Weapons track mutable on-chain stats (kills, matches used, tournament wins) that create a provenance history. Move's resource safety model guarantees that weapons cannot be duplicated, destroyed without explicit code, or transferred without owner authorization.

---

## Users

| User Type | When They Encounter This |
|-----------|--------------------------|
| **New Player** | On first login -- receives a default set of 5 weapons (one per type, Common rarity) |
| **Active Player** | In the lobby -- views inventory, equips weapons, sees skin overlays |
| **Competitive Player** | After milestones -- earns higher-rarity weapon skins through gameplay |
| **Developer** | During implementation -- builds the Move module, frontend inventory, and skin rendering |

---

## User Stories

- As a **new player**, I want to receive a starter set of weapons automatically so I can play immediately without any blockchain friction.
- As a **player**, I want to equip different weapon skins in the lobby so my weapons look unique when I pick them up in-match.
- As a **player**, I want to see my weapon's kill count and match history so I can appreciate my weapon's provenance.
- As a **competitive player**, I want to earn rare weapon skins by reaching milestones so I have visible proof of my achievements.
- As a **developer**, I want Move's resource safety to prevent weapon duplication so I do not need to build anti-cheat for item integrity.

---

## Behaviour

### Happy Path

1. Player connects wallet and enters the game for the first time.
2. The frontend detects no weapons in the player's on-chain inventory (view function returns empty).
3. The frontend triggers `batch_mint_defaults(player)` via auto-signed transaction.
4. The contract mints 5 Common weapons (one per type) with default skins and zeroed stats.
5. Player enters the lobby and sees their inventory: 5 weapons displayed as cards.
6. Player clicks a weapon to see details: type, skin, rarity, stats (kills: 0, matches: 0).
7. Player equips a Sniper skin by clicking "Equip" -- an auto-signed tx calls `equip_weapon`.
8. Player enters matchmaking. The equipped loadout is sent to the game server.
9. During the match, when the player picks up a Sniper from a weapon spawn, the game renders the equipped skin overlay on the default Sniper sprite.
10. After the match, the server calls `update_weapon_stats` to increment kills and matches for the equipped weapon.

### Edge Cases & Rules

- **Weapon pickups in-match are always default stats.** The skin is cosmetic only. A Legendary Sniper does not do more damage than a Common Sniper. The game server uses fixed weapon stats from the shared sim config, not from the NFT.
- **Player already has weapons:** `batch_mint_defaults` checks inventory and skips minting for types that already exist. Idempotent.
- **Player has multiple skins for one type:** Only one skin per weapon type can be equipped at a time. Equipping a new skin for the same type auto-unequips the old one.
- **Transfer while equipped:** Transferring an equipped weapon auto-unequips it first. The recipient receives it unequipped.
- **Weapon stat updates after match:** Only the game server (via server attestation) can call `update_weapon_stats`. This prevents players from inflating their weapon stats.
- **Rarity does not affect gameplay:** Rarity is metadata only. It affects visual flair (particle effects, name color, border glow) but never damage, fire rate, or any gameplay stat.
- **Max inventory:** No hard cap for MVP. Full version may add inventory slots.

---

## Connections

- **Depends on:** InterwovenKit auto-signing (minting and equipping are auto-signed txs), `match_registry` (match context triggers weapon stat updates)
- **Triggers:** Skin rendering in Phaser 3 (equipped skin determines sprite), lobby inventory display
- **Shares data with:** `match_registry` (weapon_id is associated with match for stat tracking), `cosmetic_nft` (similar NFT patterns, different module)

---

## MVP vs Full Version

| Aspect | MVP (v1) | Full Version |
|--------|----------|--------------|
| Weapon types | 5 (Pistol, Shotgun, Sniper, Rocket, SMG) | + melee, special event weapons |
| Skins per type | 1-2 skins per type | 10+ skins per type with seasonal additions |
| Rarity tiers | 5 tiers (Common through Legendary) | + Mythic, Limited Edition |
| Minting | Default set on first login | + crafting, trading, marketplace |
| Stats tracking | kills_with_weapon, matches_used | + headshots, longest_kill, win_rate_equipped |
| Transfer | Direct player-to-player | + marketplace listing, auction, escrow |
| Visual effects | Skin sprite swap only | + rarity particle effects, kill streak animations |
| Earning method | Milestones (100 wins = Rare skin) | + battle pass, seasonal rewards, tournaments |

---

## Security Considerations

- **Resource safety (Move guarantee):** Weapons are Move `resource` types with `store` ability. They cannot be copied (no `copy` ability), cannot be silently destroyed (no `drop` ability unless explicitly granted), and cannot exist in two places at once. This is enforced at the VM level, not application level. Developers do not need to build anti-duplication logic.
- **Server-only stat updates:** The `update_weapon_stats` function must verify a server attestation (same ed25519 pattern as match recording). Players cannot call this directly to inflate weapon stats.
- **Admin-only minting of non-default weapons:** Only the module admin (or server via attestation) can mint Rare+ weapons. `batch_mint_defaults` is callable by any player but only mints Common tier.
- **Transfer authorization:** Only the current owner can transfer a weapon. The Move type system enforces this -- `transfer_weapon` requires the sender's signer.
- **No gameplay advantage:** The contract does not store damage, fire rate, or any gameplay-affecting field. This is enforced by design: the struct simply does not have those fields.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T20    | `[ ]`  | Create Move module file: `contracts/arena/sources/weapon_nft.move` with struct definitions for WeaponNFT, WeaponType enum, Rarity enum, PlayerInventory |
| T21    | `[ ]`  | Implement `init_module` to create WeaponRegistry (global config, admin tracking, weapon counter) |
| T22    | `[ ]`  | Implement `mint_weapon(admin, recipient, weapon_type, skin_id, rarity)` -- admin-only minting for non-default weapons |
| T23    | `[ ]`  | Implement `batch_mint_defaults(player)` -- mints 5 Common weapons (one per type) if player does not already have them |
| T24    | `[ ]`  | Implement `equip_weapon(player, weapon_id)` and `unequip_weapon(player, weapon_id)` -- manages equipped loadout per weapon type slot |
| T25    | `[ ]`  | Implement `transfer_weapon(from, to, weapon_id)` -- ownership transfer with auto-unequip |
| T26    | `[ ]`  | Implement `update_weapon_stats(server_sig, weapon_id, kills_delta, matches_delta)` -- server-attested stat updates |
| T27    | `[ ]`  | Implement view functions: `get_inventory(player)`, `get_weapon(weapon_id)`, `get_equipped(player)` |
| T28    | `[ ]`  | Write Move unit tests: mint, equip/unequip, transfer, stat updates, duplicate prevention, default batch idempotency |
| T29    | `[ ]`  | Frontend: build inventory UI component (weapon cards, equip button, stat display) and integrate with auto-signed tx calls |

---

## Implementation Guide

### 1. Move Contract: `weapon_nft`

#### File Location

```
contracts/arena/sources/weapon_nft.move
```

#### Why Move Resources Prevent Duplication (Developer Reference)

Move's type system has four abilities: `copy`, `drop`, `store`, `key`. A resource used for NFTs should have `store` and `key` but NOT `copy` or `drop`:

- **No `copy`:** The VM physically prevents any instruction that would duplicate the resource. You cannot assign a weapon to two variables, pass it to two functions simultaneously, or clone it in any way. This is enforced at bytecode verification time -- before the code even runs.
- **No `drop`:** The VM ensures the resource must be explicitly moved somewhere (stored, transferred, or destroyed via a designated function). If code ends without placing the resource, the transaction aborts. This prevents accidental loss.
- **`store`:** Allows the resource to be stored in global storage under an address, and to exist inside other structs.
- **`key`:** Allows the resource to be a top-level value in global storage, queryable by address.

This means: **a weapon NFT is a linear type**. It has exactly one owner at any point. Transferring it removes it from the sender and gives it to the recipient atomically. No duplicates. No loss. No application-level checks needed.

```
// This code would FAIL to compile:
let weapon = get_weapon(id);
let weapon_copy = weapon;   // ERROR: WeaponNFT does not have 'copy'
give_to_alice(weapon);
give_to_bob(weapon_copy);   // impossible
```

#### Struct Definitions

```move
module arena::weapon_nft {
    use std::string::String;
    use std::signer;
    use std::vector;
    use std::error;
    use std::option::{Self, Option};
    use initia_std::table::{Self, Table};
    use initia_std::event;

    // =========================================================================
    // Error codes
    // =========================================================================
    const E_NOT_ADMIN: u64 = 100;
    const E_WEAPON_NOT_FOUND: u64 = 101;
    const E_NOT_OWNER: u64 = 102;
    const E_ALREADY_EQUIPPED: u64 = 103;
    const E_NOT_EQUIPPED: u64 = 104;
    const E_DEFAULTS_ALREADY_MINTED: u64 = 105;
    const E_INVALID_WEAPON_TYPE: u64 = 106;
    const E_INVALID_SIGNATURE: u64 = 107;

    // =========================================================================
    // Constants: Weapon Types
    // =========================================================================
    const WEAPON_PISTOL: u8 = 0;
    const WEAPON_SHOTGUN: u8 = 1;
    const WEAPON_SNIPER: u8 = 2;
    const WEAPON_ROCKET: u8 = 3;
    const WEAPON_SMG: u8 = 4;
    const WEAPON_TYPE_COUNT: u8 = 5;

    // =========================================================================
    // Constants: Rarity Tiers
    // =========================================================================
    const RARITY_COMMON: u8 = 0;
    const RARITY_UNCOMMON: u8 = 1;
    const RARITY_RARE: u8 = 2;
    const RARITY_EPIC: u8 = 3;
    const RARITY_LEGENDARY: u8 = 4;

    // =========================================================================
    // Structs
    // =========================================================================

    /// Metadata for a weapon skin. Immutable after minting.
    struct WeaponMetadata has store, copy, drop {
        name: String,           // e.g. "Desert Eagle", "Neon Blast Shotgun"
        description: String,    // flavor text
        image_uri: String,      // URI to the skin sprite/image
    }

    /// Mutable properties that update as the weapon is used in matches.
    struct WeaponMutableStats has store, copy, drop {
        matches_used: u64,              // total matches where this weapon was equipped
        kills_with_weapon: u64,         // total kills made while using this weapon type in-match
        tournament_wins_equipped: u64,  // tournament wins while this was equipped
    }

    /// The core weapon NFT resource.
    /// Has `store` + `key` but NOT `copy` or `drop`.
    /// This makes it a linear resource: exactly one owner, no duplication, no silent destruction.
    struct WeaponNFT has store, key {
        weapon_id: u64,           // globally unique, auto-incrementing
        weapon_type: u8,          // WEAPON_PISTOL..WEAPON_SMG (0-4)
        skin_id: u64,             // references a specific skin within the weapon type
        rarity: u8,               // RARITY_COMMON..RARITY_LEGENDARY (0-4)
        owner: address,           // current owner address
        metadata: WeaponMetadata,
        stats: WeaponMutableStats,
    }

    /// Per-player inventory and equipped loadout.
    /// Stored under each player's address.
    struct PlayerInventory has key {
        /// All weapon IDs owned by this player.
        owned_weapon_ids: vector<u64>,
        /// Equipped weapon ID per weapon type slot (index = weapon_type).
        /// Option::none means nothing equipped for that slot.
        equipped: vector<Option<u64>>,  // length == WEAPON_TYPE_COUNT (5)
        /// Whether this player has received the default weapon set.
        defaults_minted: bool,
    }

    /// Global weapon registry. Stored at module deployer address.
    struct WeaponRegistry has key {
        admin: address,
        next_weapon_id: u64,
        weapons: Table<u64, WeaponNFT>,   // weapon_id -> WeaponNFT
        total_weapons_minted: u64,
        server_public_key: vector<u8>,     // for stat update attestation
    }

    // =========================================================================
    // Events
    // =========================================================================

    #[event]
    struct WeaponMintedEvent has drop, store {
        weapon_id: u64,
        weapon_type: u8,
        skin_id: u64,
        rarity: u8,
        owner: address,
    }

    #[event]
    struct WeaponEquippedEvent has drop, store {
        weapon_id: u64,
        weapon_type: u8,
        player: address,
    }

    #[event]
    struct WeaponTransferredEvent has drop, store {
        weapon_id: u64,
        from: address,
        to: address,
    }

    #[event]
    struct WeaponStatsUpdatedEvent has drop, store {
        weapon_id: u64,
        kills_delta: u64,
        matches_delta: u64,
    }

    // =========================================================================
    // init_module
    // =========================================================================

    fun init_module(deployer: &signer) {
        let deployer_addr = signer::address_of(deployer);
        move_to(deployer, WeaponRegistry {
            admin: deployer_addr,
            next_weapon_id: 1,
            weapons: table::new<u64, WeaponNFT>(),
            total_weapons_minted: 0,
            server_public_key: vector::empty<u8>(),
        });
    }

    // =========================================================================
    // Admin functions
    // =========================================================================

    /// Set the server public key for stat update attestation.
    public entry fun set_server_key(
        admin: &signer,
        public_key_bytes: vector<u8>,
    ) acquires WeaponRegistry {
        let registry = borrow_global_mut<WeaponRegistry>(@arena);
        assert!(signer::address_of(admin) == registry.admin, error::permission_denied(E_NOT_ADMIN));
        registry.server_public_key = public_key_bytes;
    }

    /// Admin-only mint for non-default weapons (rewards, milestones, etc.)
    public entry fun mint_weapon(
        admin: &signer,
        recipient: address,
        weapon_type: u8,
        skin_id: u64,
        rarity: u8,
        name: String,
        description: String,
        image_uri: String,
    ) acquires WeaponRegistry {
        let registry = borrow_global_mut<WeaponRegistry>(@arena);
        assert!(signer::address_of(admin) == registry.admin, error::permission_denied(E_NOT_ADMIN));
        assert!(weapon_type < WEAPON_TYPE_COUNT, error::invalid_argument(E_INVALID_WEAPON_TYPE));

        let weapon_id = registry.next_weapon_id;
        registry.next_weapon_id = weapon_id + 1;
        registry.total_weapons_minted = registry.total_weapons_minted + 1;

        let weapon = WeaponNFT {
            weapon_id,
            weapon_type,
            skin_id,
            rarity,
            owner: recipient,
            metadata: WeaponMetadata { name, description, image_uri },
            stats: WeaponMutableStats {
                matches_used: 0,
                kills_with_weapon: 0,
                tournament_wins_equipped: 0,
            },
        };

        table::add(&mut registry.weapons, weapon_id, weapon);

        // Ensure player inventory exists and add weapon to it
        ensure_inventory_exists(recipient);
        // Note: in a real implementation, you would use a reference to the
        // PlayerInventory stored at the recipient's address.
        // Simplified here for clarity.

        event::emit(WeaponMintedEvent {
            weapon_id,
            weapon_type,
            skin_id,
            rarity,
            owner: recipient,
        });
    }

    // =========================================================================
    // Player functions
    // =========================================================================

    /// Mint the default 5 weapons (one per type, Common, default skin) for a new player.
    /// Idempotent: does nothing if defaults already minted.
    public entry fun batch_mint_defaults(
        player: &signer,
    ) acquires WeaponRegistry, PlayerInventory {
        let player_addr = signer::address_of(player);
        ensure_inventory_exists_signer(player);

        let inventory = borrow_global_mut<PlayerInventory>(player_addr);
        if (inventory.defaults_minted) {
            return // already minted, idempotent
        };

        let registry = borrow_global_mut<WeaponRegistry>(@arena);

        let default_names = vector[
            std::string::utf8(b"Standard Pistol"),
            std::string::utf8(b"Standard Shotgun"),
            std::string::utf8(b"Standard Sniper"),
            std::string::utf8(b"Standard Rocket Launcher"),
            std::string::utf8(b"Standard SMG"),
        ];

        let i: u8 = 0;
        while (i < WEAPON_TYPE_COUNT) {
            let weapon_id = registry.next_weapon_id;
            registry.next_weapon_id = weapon_id + 1;
            registry.total_weapons_minted = registry.total_weapons_minted + 1;

            let weapon = WeaponNFT {
                weapon_id,
                weapon_type: i,
                skin_id: 0, // default skin
                rarity: RARITY_COMMON,
                owner: player_addr,
                metadata: WeaponMetadata {
                    name: *vector::borrow(&default_names, (i as u64)),
                    description: std::string::utf8(b"Standard issue weapon"),
                    image_uri: std::string::utf8(b""),
                },
                stats: WeaponMutableStats {
                    matches_used: 0,
                    kills_with_weapon: 0,
                    tournament_wins_equipped: 0,
                },
            };

            table::add(&mut registry.weapons, weapon_id, weapon);
            vector::push_back(&mut inventory.owned_weapon_ids, weapon_id);

            // Auto-equip defaults
            let slot = vector::borrow_mut(&mut inventory.equipped, (i as u64));
            *slot = option::some(weapon_id);

            event::emit(WeaponMintedEvent {
                weapon_id,
                weapon_type: i,
                skin_id: 0,
                rarity: RARITY_COMMON,
                owner: player_addr,
            });

            i = i + 1;
        };

        inventory.defaults_minted = true;
    }

    /// Equip a weapon. Replaces any currently equipped weapon of the same type.
    public entry fun equip_weapon(
        player: &signer,
        weapon_id: u64,
    ) acquires WeaponRegistry, PlayerInventory {
        let player_addr = signer::address_of(player);
        let registry = borrow_global<WeaponRegistry>(@arena);

        // Verify weapon exists and player owns it
        assert!(table::contains(&registry.weapons, weapon_id), error::not_found(E_WEAPON_NOT_FOUND));
        let weapon = table::borrow(&registry.weapons, weapon_id);
        assert!(weapon.owner == player_addr, error::permission_denied(E_NOT_OWNER));

        let weapon_type = weapon.weapon_type;

        // Update equipped slot (auto-unequips previous weapon of same type)
        let inventory = borrow_global_mut<PlayerInventory>(player_addr);
        let slot = vector::borrow_mut(&mut inventory.equipped, (weapon_type as u64));
        *slot = option::some(weapon_id);

        event::emit(WeaponEquippedEvent {
            weapon_id,
            weapon_type,
            player: player_addr,
        });
    }

    /// Unequip a weapon from its type slot.
    public entry fun unequip_weapon(
        player: &signer,
        weapon_id: u64,
    ) acquires WeaponRegistry, PlayerInventory {
        let player_addr = signer::address_of(player);
        let registry = borrow_global<WeaponRegistry>(@arena);

        assert!(table::contains(&registry.weapons, weapon_id), error::not_found(E_WEAPON_NOT_FOUND));
        let weapon = table::borrow(&registry.weapons, weapon_id);
        assert!(weapon.owner == player_addr, error::permission_denied(E_NOT_OWNER));

        let weapon_type = weapon.weapon_type;

        let inventory = borrow_global_mut<PlayerInventory>(player_addr);
        let slot = vector::borrow_mut(&mut inventory.equipped, (weapon_type as u64));
        *slot = option::none();
    }

    /// Transfer a weapon to another player.
    /// Auto-unequips if currently equipped.
    public entry fun transfer_weapon(
        from: &signer,
        to: address,
        weapon_id: u64,
    ) acquires WeaponRegistry, PlayerInventory {
        let from_addr = signer::address_of(from);
        let registry = borrow_global_mut<WeaponRegistry>(@arena);

        assert!(table::contains(&registry.weapons, weapon_id), error::not_found(E_WEAPON_NOT_FOUND));

        // Verify ownership
        let weapon = table::borrow_mut(&mut registry.weapons, weapon_id);
        assert!(weapon.owner == from_addr, error::permission_denied(E_NOT_OWNER));

        // Auto-unequip from sender
        let from_inventory = borrow_global_mut<PlayerInventory>(from_addr);
        let weapon_type = weapon.weapon_type;
        let slot = vector::borrow_mut(&mut from_inventory.equipped, (weapon_type as u64));
        if (option::is_some(slot) && *option::borrow(slot) == weapon_id) {
            *slot = option::none();
        };

        // Remove from sender's owned list
        let (found, idx) = vector::index_of(&from_inventory.owned_weapon_ids, &weapon_id);
        if (found) {
            vector::remove(&mut from_inventory.owned_weapon_ids, idx);
        };

        // Update weapon owner
        weapon.owner = to;

        // Add to recipient's inventory
        ensure_inventory_exists(to);
        let to_inventory = borrow_global_mut<PlayerInventory>(to);
        vector::push_back(&mut to_inventory.owned_weapon_ids, weapon_id);

        event::emit(WeaponTransferredEvent {
            weapon_id,
            from: from_addr,
            to,
        });
    }

    /// Update weapon stats after a match. Server-attested only.
    /// Called by the server after match recording to increment weapon usage stats.
    public entry fun update_weapon_stats(
        _sender: &signer,
        server_signature: vector<u8>,
        stat_data_bytes: vector<u8>,
        weapon_id: u64,
        kills_delta: u64,
        matches_delta: u64,
        tournament_wins_delta: u64,
    ) acquires WeaponRegistry {
        let registry = borrow_global_mut<WeaponRegistry>(@arena);

        // Verify server signature (same pattern as match_registry)
        use std::ed25519;
        let pk = ed25519::new_unvalidated_public_key_from_bytes(registry.server_public_key);
        let sig = ed25519::new_signature_from_bytes(server_signature);
        assert!(
            ed25519::signature_verify_strict(&sig, &pk, stat_data_bytes),
            error::permission_denied(E_INVALID_SIGNATURE)
        );

        assert!(table::contains(&registry.weapons, weapon_id), error::not_found(E_WEAPON_NOT_FOUND));
        let weapon = table::borrow_mut(&mut registry.weapons, weapon_id);
        weapon.stats.kills_with_weapon = weapon.stats.kills_with_weapon + kills_delta;
        weapon.stats.matches_used = weapon.stats.matches_used + matches_delta;
        weapon.stats.tournament_wins_equipped = weapon.stats.tournament_wins_equipped + tournament_wins_delta;

        event::emit(WeaponStatsUpdatedEvent {
            weapon_id,
            kills_delta,
            matches_delta,
        });
    }

    // =========================================================================
    // View functions
    // =========================================================================

    #[view]
    /// Returns all weapon IDs owned by a player.
    public fun get_inventory(player: address): vector<u64> acquires PlayerInventory {
        let inventory = borrow_global<PlayerInventory>(player);
        inventory.owned_weapon_ids
    }

    #[view]
    /// Returns the full WeaponNFT data for a given weapon_id.
    public fun get_weapon(weapon_id: u64): WeaponNFT acquires WeaponRegistry {
        let registry = borrow_global<WeaponRegistry>(@arena);
        *table::borrow(&registry.weapons, weapon_id)
    }

    #[view]
    /// Returns the equipped weapon IDs per slot for a player.
    /// Index 0 = Pistol slot, 1 = Shotgun, 2 = Sniper, 3 = Rocket, 4 = SMG.
    /// Option::none means nothing equipped for that slot.
    public fun get_equipped(player: address): vector<Option<u64>> acquires PlayerInventory {
        let inventory = borrow_global<PlayerInventory>(player);
        inventory.equipped
    }

    // =========================================================================
    // Internal helpers
    // =========================================================================

    /// Ensure a PlayerInventory resource exists at the given address.
    /// For non-signer creation (e.g., transfer recipient), this requires
    /// the module to have stored the inventory at deploy time or using
    /// a global table pattern. Simplified here.
    fun ensure_inventory_exists(player: address) {
        // In practice, use a global table in WeaponRegistry:
        //   inventories: Table<address, PlayerInventory>
        // instead of move_to, since we cannot call move_to without a signer.
        // This is shown in the signer version below.
        // For the non-signer case, the global table approach is required.
    }

    fun ensure_inventory_exists_signer(player: &signer) {
        let addr = signer::address_of(player);
        if (!exists<PlayerInventory>(addr)) {
            let equipped = vector::empty<Option<u64>>();
            let i: u8 = 0;
            while (i < WEAPON_TYPE_COUNT) {
                vector::push_back(&mut equipped, option::none());
                i = i + 1;
            };
            move_to(player, PlayerInventory {
                owned_weapon_ids: vector::empty<u64>(),
                equipped,
                defaults_minted: false,
            });
        };
    }
}
```

> **IMPORTANT IMPLEMENTATION NOTE:** The `ensure_inventory_exists` for non-signer addresses (transfer recipients) cannot use `move_to` because it requires a `&signer`. The recommended pattern for MVP is to store inventories in a `Table<address, PlayerInventory>` inside `WeaponRegistry` (same pattern as `match_registry` uses for profiles). The code above shows the signer version for clarity. When implementing, choose one storage pattern consistently:
>
> - **Option A (shown above):** `PlayerInventory` as a top-level resource at the player's address. Requires `move_to` with signer. Transfer recipients must have called `batch_mint_defaults` or a setup function first.
> - **Option B (recommended for MVP):** `Table<address, PlayerInventory>` inside `WeaponRegistry`. No signer needed for recipient. All inventory operations go through the registry.

---

### 2. Weapon Types and Skins: Data Reference

#### Weapon Types (In-Game Stats -- NOT stored on-chain)

These stats live in the shared sim package (`packages/sim/src/weapons.ts`) and are identical for all players regardless of NFT rarity:

```typescript
// packages/sim/src/weapons.ts

export enum WeaponType {
  Pistol = 0,
  Shotgun = 1,
  Sniper = 2,
  Rocket = 3,
  SMG = 4,
}

export interface WeaponGameStats {
  damage: number;
  fireRate: number;      // shots per second
  range: number;         // pixels
  projectileSpeed: number;
  magazineSize: number;
  reloadTime: number;    // ms
  spread: number;        // degrees
}

export const WEAPON_STATS: Record<WeaponType, WeaponGameStats> = {
  [WeaponType.Pistol]:  { damage: 20, fireRate: 4,   range: 400, projectileSpeed: 800, magazineSize: 12, reloadTime: 1200, spread: 3 },
  [WeaponType.Shotgun]: { damage: 8,  fireRate: 1.2, range: 200, projectileSpeed: 600, magazineSize: 6,  reloadTime: 2000, spread: 25 },
  [WeaponType.Sniper]:  { damage: 75, fireRate: 0.8, range: 800, projectileSpeed: 1200, magazineSize: 5, reloadTime: 2500, spread: 0.5 },
  [WeaponType.Rocket]:  { damage: 100, fireRate: 0.5, range: 600, projectileSpeed: 400, magazineSize: 2, reloadTime: 3000, spread: 0 },
  [WeaponType.SMG]:     { damage: 12, fireRate: 10,  range: 350, projectileSpeed: 700, magazineSize: 30, reloadTime: 1500, spread: 8 },
};
```

#### Skin Registry (Static Config)

```typescript
// apps/client/src/config/weaponSkins.ts

export interface WeaponSkin {
  skinId: number;
  weaponType: number;
  name: string;
  rarity: number; // 0-4
  spriteKey: string; // Phaser sprite atlas key
  framePrefix: string; // frame name prefix in atlas
}

export const WEAPON_SKINS: WeaponSkin[] = [
  // Pistol skins
  { skinId: 0, weaponType: 0, name: "Standard Pistol",     rarity: 0, spriteKey: "weapons", framePrefix: "pistol_default" },
  { skinId: 1, weaponType: 0, name: "Desert Eagle Gold",   rarity: 2, spriteKey: "weapons", framePrefix: "pistol_gold" },
  { skinId: 2, weaponType: 0, name: "Neon Viper Pistol",   rarity: 4, spriteKey: "weapons", framePrefix: "pistol_neon" },

  // Shotgun skins
  { skinId: 10, weaponType: 1, name: "Standard Shotgun",    rarity: 0, spriteKey: "weapons", framePrefix: "shotgun_default" },
  { skinId: 11, weaponType: 1, name: "Rustic Boomstick",    rarity: 1, spriteKey: "weapons", framePrefix: "shotgun_rustic" },

  // Sniper skins
  { skinId: 20, weaponType: 2, name: "Standard Sniper",     rarity: 0, spriteKey: "weapons", framePrefix: "sniper_default" },
  { skinId: 21, weaponType: 2, name: "Arctic Precision",    rarity: 3, spriteKey: "weapons", framePrefix: "sniper_arctic" },

  // Rocket skins
  { skinId: 30, weaponType: 3, name: "Standard Rocket",     rarity: 0, spriteKey: "weapons", framePrefix: "rocket_default" },
  { skinId: 31, weaponType: 3, name: "Inferno Launcher",    rarity: 3, spriteKey: "weapons", framePrefix: "rocket_inferno" },

  // SMG skins
  { skinId: 40, weaponType: 4, name: "Standard SMG",        rarity: 0, spriteKey: "weapons", framePrefix: "smg_default" },
  { skinId: 41, weaponType: 4, name: "Chrome Shredder",     rarity: 2, spriteKey: "weapons", framePrefix: "smg_chrome" },
];
```

---

### 3. Lobby Rendering vs In-Match Rendering

#### Lobby (Inventory Screen)

In the lobby, weapons are displayed as UI cards (React components, not Phaser sprites):

```
+---------------------------+
|  [Weapon Sprite]          |
|  Desert Eagle Gold        |
|  Type: Pistol             |
|  Rarity: ★★★ Rare        |
|  Kills: 47 | Matches: 12 |
|  [EQUIP] [DETAILS]       |
+---------------------------+
```

The lobby reads equipped loadout from the chain via `get_equipped(playerAddress)` view function.

#### In-Match (Phaser 3 Skin Overlay)

When the player picks up a weapon in-match:

1. The game server tells all clients: "Player X picked up weapon type Sniper at position (x, y)."
2. Each client checks: what skin does Player X have equipped for Sniper?
3. The client looks up the `spriteKey` and `framePrefix` from the skin config.
4. The weapon sprite on the player character uses the skin's frames instead of default.

```typescript
// apps/client/src/game/systems/WeaponRenderSystem.ts

import { WEAPON_SKINS } from "../../config/weaponSkins";

export function getWeaponSpriteFrame(
  weaponType: number,
  equippedSkinId: number | null,
  animState: string // "idle" | "fire" | "reload"
): { key: string; frame: string } {
  // Find the equipped skin, or fall back to default (skinId 0 for each type)
  const skin = WEAPON_SKINS.find(
    (s) =>
      s.weaponType === weaponType &&
      s.skinId === (equippedSkinId ?? weaponType * 10) // default skin IDs: 0, 10, 20, 30, 40
  );

  if (!skin) {
    // Absolute fallback to default
    return { key: "weapons", frame: `weapon_${weaponType}_default_${animState}` };
  }

  return {
    key: skin.spriteKey,
    frame: `${skin.framePrefix}_${animState}`,
  };
}
```

---

### 4. Frontend: Inventory Hook and Components

#### File Location

```
apps/client/src/hooks/useWeaponInventory.ts
apps/client/src/components/lobby/WeaponInventory.tsx
apps/client/src/components/lobby/WeaponCard.tsx
```

#### Hook: `useWeaponInventory`

```typescript
// apps/client/src/hooks/useWeaponInventory.ts

import { useState, useEffect, useCallback } from "react";
import { useInterwovenKit } from "@initia/interwovenkit-react";
import { MsgExecute } from "@initia/initia.proto/initia/move/v1/tx";
import { RESTClient } from "@initia/initia.js";

const CHAIN_ID = import.meta.env.VITE_CHAIN_ID;
const MODULE_ADDRESS = import.meta.env.VITE_MODULE_ADDRESS;
const NATIVE_DENOM = import.meta.env.VITE_NATIVE_DENOM || "umin";
const REST_URL = import.meta.env.VITE_REST_URL || "http://localhost:1317";

const client = new RESTClient(REST_URL);

interface WeaponNFTData {
  weaponId: number;
  weaponType: number;
  skinId: number;
  rarity: number;
  name: string;
  description: string;
  kills: number;
  matchesUsed: number;
}

export function useWeaponInventory() {
  const { initiaAddress, requestTxSync, autoSign } = useInterwovenKit();
  const [weapons, setWeapons] = useState<WeaponNFTData[]>([]);
  const [equipped, setEquipped] = useState<(number | null)[]>([null, null, null, null, null]);
  const [loading, setLoading] = useState(true);

  const isAutoSignEnabled = autoSign.isEnabledByChain[CHAIN_ID] ?? false;

  // Fetch inventory from chain
  const fetchInventory = useCallback(async () => {
    if (!initiaAddress) return;
    setLoading(true);
    try {
      const inventoryResult = await client.move.viewFunction(
        MODULE_ADDRESS,
        "weapon_nft",
        "get_inventory",
        [],
        [initiaAddress]
      );
      // Parse and set weapons...
      // (Response format depends on Initia REST client output)

      const equippedResult = await client.move.viewFunction(
        MODULE_ADDRESS,
        "weapon_nft",
        "get_equipped",
        [],
        [initiaAddress]
      );
      // Parse and set equipped slots...
    } catch (err) {
      console.error("Failed to fetch inventory:", err);
    } finally {
      setLoading(false);
    }
  }, [initiaAddress]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  // Mint defaults if inventory is empty
  const mintDefaults = useCallback(async () => {
    if (!initiaAddress) return;
    try {
      await requestTxSync({
        chainId: CHAIN_ID,
        autoSign: isAutoSignEnabled,
        feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
        messages: [
          {
            typeUrl: "/initia.move.v1.MsgExecute",
            value: MsgExecute.fromPartial({
              sender: initiaAddress,
              moduleAddress: MODULE_ADDRESS,
              moduleName: "weapon_nft",
              functionName: "batch_mint_defaults",
              typeArgs: [],
              args: [],
            }),
          },
        ],
      });
      await fetchInventory(); // refresh after minting
    } catch (err) {
      console.error("Failed to mint default weapons:", err);
    }
  }, [initiaAddress, requestTxSync, isAutoSignEnabled, fetchInventory]);

  // Equip a weapon
  const equipWeapon = useCallback(
    async (weaponId: number) => {
      if (!initiaAddress) return;
      try {
        await requestTxSync({
          chainId: CHAIN_ID,
          autoSign: isAutoSignEnabled,
          feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
          messages: [
            {
              typeUrl: "/initia.move.v1.MsgExecute",
              value: MsgExecute.fromPartial({
                sender: initiaAddress,
                moduleAddress: MODULE_ADDRESS,
                moduleName: "weapon_nft",
                functionName: "equip_weapon",
                typeArgs: [],
                args: [
                  // BCS-encoded u64 weapon_id
                  new Uint8Array(
                    new BigUint64Array([BigInt(weaponId)]).buffer
                  ),
                ],
              }),
            },
          ],
        });
        await fetchInventory();
      } catch (err) {
        console.error("Failed to equip weapon:", err);
      }
    },
    [initiaAddress, requestTxSync, isAutoSignEnabled, fetchInventory]
  );

  return {
    weapons,
    equipped,
    loading,
    mintDefaults,
    equipWeapon,
    fetchInventory,
  };
}
```

---

### 5. Minting Flow: When and How Weapons Are Created

#### First Login (Default Set)

```
Player connects wallet
  -> Frontend calls get_inventory(address)
  -> Returns empty
  -> Frontend calls batch_mint_defaults() via auto-signed tx
  -> Contract mints 5 Common weapons, auto-equips all
  -> Frontend refreshes inventory
  -> Player sees 5 default weapons
```

#### Milestone Rewards (Earned Skins)

```
Player reaches 100 wins
  -> Server detects milestone via match_registry stats
  -> Server calls mint_weapon(admin, player, Sniper, skin_21, RARE, ...) via admin tx
  -> Player receives notification: "New weapon skin unlocked!"
  -> Frontend refreshes inventory
  -> Player sees new Arctic Precision Sniper in inventory
```

For MVP, milestone detection is server-side: after recording a match, the server checks if the winning player crossed a milestone threshold and triggers the admin mint if so.

---

### 6. Deployment and Testing

```bash
cd contracts/arena

# Build (weapon_nft is in the same package as match_registry)
minitiad move build --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

# Test
minitiad move test --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

# Deploy (deploys entire arena package including all modules)
minitiad move deploy --build \
  --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS \
  --from gas-station \
  --keyring-backend test \
  --chain-id arena-1 \
  --gas auto --gas-adjustment 1.4 --yes
```

---

## Open Questions

- [ ] Should `PlayerInventory` be stored as a top-level resource at the player's address (requires signer) or in a global `Table<address, PlayerInventory>` inside `WeaponRegistry` (no signer needed for recipients)? The global table is simpler for transfers but centralizes storage.
- [ ] How should weapon skin sprites be stored and distributed? Options: bundled in client build, CDN, IPFS. For hackathon MVP, bundled in client is simplest.
- [ ] Should weapon stats (kills, matches) be updated in the same transaction as match recording, or in a separate transaction? Same tx reduces on-chain calls but increases gas per match.
- [ ] What milestones trigger non-default weapon minting? Need a concrete list for MVP (e.g., 10 wins, 50 wins, 100 wins, first tournament win).
- [ ] Should there be a weapon marketplace/trading UI for MVP or is that deferred? Current implementation supports `transfer_weapon` but no UI for discovering trades.

---

## Notes

- The weapon system is intentionally cosmetic-only to ensure competitive fairness. This is a core design principle: "no pay-to-win, no grind-to-win."
- Move's resource safety is the primary anti-cheat for item integrity. Developers do not need to build duplicate detection, balance tracking, or inventory reconciliation. The VM handles it.
- Weapon stats (kills, matches) create "weapon provenance" -- a history that makes each weapon unique over time. A Common Pistol with 1000 kills is more interesting than a Legendary Pistol with 0 kills.
- All weapon types share the `contracts/arena/` Move package. They are compiled and deployed together. There is no separate deployment for weapons vs match recording.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
