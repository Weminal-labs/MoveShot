# Feature: On-Chain Character Cosmetics

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

Character cosmetics are on-chain Move NFTs that cover everything outside of weapon skins: character skins, emotes, arena themes, titles, and achievement badges. All cosmetics are purely visual and never affect gameplay. Every new player receives a free default set so the game is fully playable without any blockchain interaction beyond wallet connection. Cosmetics are minted as Move resources in the `cosmetic_nft` module (separate from `weapon_nft`) and tracked per-player with equip slots. Achievement badges are automatically minted when players reach on-chain milestones (100 wins, first tournament, etc.), creating a permanent record of accomplishment.

---

## Users

| User Type | When They Encounter This |
|-----------|--------------------------|
| **New Player** | On first login -- receives default character skin, no-op emote, default arena theme |
| **Active Player** | In the lobby -- browses cosmetics, equips skins, previews emotes |
| **Competitive Player** | After milestones -- earns achievement badges and titles automatically |
| **Spectator** | During matches -- sees other players' equipped skins, titles, and emotes |

---

## User Stories

- As a **new player**, I want to have a playable character skin immediately so I never feel blocked by blockchain requirements.
- As a **player**, I want to equip different character skins so my avatar looks unique in matches.
- As a **player**, I want to use emotes during matches so I can express reactions (after a kill, at round start).
- As a **competitive player**, I want achievement badges displayed on my profile so others can see my milestones.
- As a **player**, I want a title above my character (like "Champion") so my rank is visible during gameplay.
- As a **player**, I want to choose an arena theme so my preferred visual style is shown when I host matches.

---

## Behaviour

### Happy Path

1. Player connects wallet and enters the game for the first time.
2. The frontend detects no cosmetics in the player's on-chain inventory.
3. The frontend triggers `batch_mint_defaults(player)` via auto-signed transaction.
4. The contract mints a default set:
   - 1 CharacterSkin ("Recruit" -- gray/neutral soldier)
   - 1 Emote ("Wave" -- basic greeting)
   - 1 ArenaTheme ("Industrial" -- the default map theme)
   - 1 Title ("Rookie" -- starter title)
   - No badges (badges are earned, never given free)
5. Player enters the lobby and sees their cosmetics inventory organized by type.
6. Player equips a character skin -- the lobby avatar updates immediately.
7. Player enters a match. Their character renders with the equipped skin sprites.
8. During the match, player presses the emote key (e.g., `T`). The emote animation plays above their character, visible to both players.
9. After the match, the player wins their 100th game. The server detects this milestone.
10. The server triggers an admin mint of the "Centurion" badge for the player.
11. The player sees a notification: "Achievement unlocked: Centurion (100 Wins)".
12. The badge appears on their profile and in the post-match screen.

### Edge Cases & Rules

- **Cosmetics are NEVER gameplay-affecting.** No stat boosts, no hitbox changes, no visibility advantages. Character skins must maintain the same silhouette dimensions as the default skin.
- **One equipped item per slot.** A player can only have one CharacterSkin equipped, one Title displayed, etc. Equipping a new one auto-unequips the old one.
- **Badges cannot be unequipped or transferred.** Once earned, a badge is permanently on the player's profile. It is a soulbound token (no `transfer` for badges).
- **Emotes have a cooldown.** The game server enforces a 3-second cooldown between emote uses to prevent spam. This is server-side logic, not on-chain.
- **Arena theme is host-preference.** When two players match, the host's (player 1's) arena theme is used. Full version could add theme voting.
- **Default set is idempotent.** `batch_mint_defaults` checks if defaults are already minted. Safe to call multiple times.
- **Titles can be empty.** A player can unequip their title to show no text above their character.

---

## Connections

- **Depends on:** InterwovenKit auto-signing (minting and equipping), `match_registry` (milestone tracking for badge eligibility), Phaser 3 sprite system (rendering skins and emotes)
- **Triggers:** Profile page display (shows badges, title, equipped skin), in-match rendering (skin sprites, emote animations, arena theme)
- **Shares data with:** `match_registry` (reads player stats for milestone detection), `weapon_nft` (similar NFT patterns, separate module, shared registry approach)

---

## MVP vs Full Version

| Aspect | MVP (v1) | Full Version |
|--------|----------|--------------|
| Character skins | 3 total (1 default + 2 earnable) | 20+ with seasonal additions |
| Emotes | 3 total (Wave, Taunt, GG) | 15+ with animated/sound emotes |
| Arena themes | 2 total (Industrial, Neon) | 8+ with dynamic weather/time |
| Titles | 5 total (Rookie, Veteran, Champion, Sniper Elite, Centurion) | 20+ with custom color/font |
| Badges | 5 milestones (10/50/100 wins, first tourney, 10-kill streak) | 30+ with tiered badge levels |
| Skin preview | Static sprite in lobby | Full animated preview with lighting |
| Trading | No trading for MVP | Marketplace with listing/bidding |
| Emote wheel | Single emote key (cycles through equipped) | Radial emote wheel with quick-select |

---

## Security Considerations

- **Soulbound badges:** Achievement badges must NOT have transfer capability. The `CosmeticNFT` struct allows transfer for skins, emotes, and themes, but badges are filtered out in the `transfer_cosmetic` function. This prevents achievement selling.
- **Server-only badge minting:** Only the game server (via ed25519 attestation) or the admin can mint badges. Players cannot self-award badges.
- **Skin silhouette enforcement:** Character skins must maintain identical hitbox dimensions. This is enforced by the Phaser sprite loading system (all character skins use the same atlas frame dimensions), not on-chain.
- **Emote spam prevention:** The 3-second cooldown is enforced server-side in the Colyseus room. The on-chain emote NFT tracks `times_used` but does not enforce rate limits.
- **No hidden stats:** Cosmetic NFTs have no damage, health, or speed fields. The struct definition physically cannot store gameplay-affecting values.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T30    | `[ ]`  | Create Move module file: `contracts/arena/sources/cosmetic_nft.move` with all struct definitions |
| T31    | `[ ]`  | Implement `init_module` to create CosmeticRegistry with admin config and server key |
| T32    | `[ ]`  | Implement `mint_cosmetic(admin, recipient, cosmetic_type, item_id, metadata)` -- admin-only minting |
| T33    | `[ ]`  | Implement `batch_mint_defaults(player)` -- mints default CharacterSkin, Emote, ArenaTheme, and Title |
| T34    | `[ ]`  | Implement `equip_cosmetic(player, cosmetic_id, slot)` and `unequip_cosmetic(player, slot)` -- manages per-type equip slots |
| T35    | `[ ]`  | Implement `transfer_cosmetic(from, to, cosmetic_id)` -- blocks badge transfers, handles other types |
| T36    | `[ ]`  | Implement `mint_badge(server_sig, player, badge_type, stat_data_bytes)` -- server-attested badge minting for milestones |
| T37    | `[ ]`  | Implement view functions: `get_cosmetics(player)`, `get_equipped(player)`, `get_badges(player)` |
| T38    | `[ ]`  | Write Move unit tests: default minting, equip/unequip, badge soulbound enforcement, transfer blocking for badges |
| T39    | `[ ]`  | Frontend: build cosmetics UI (inventory tabs by type, equip buttons, badge showcase, skin preview) and Phaser skin rendering integration |

---

## Implementation Guide

### 1. Move Contract: `cosmetic_nft`

#### File Location

```
contracts/arena/sources/cosmetic_nft.move
```

#### Struct Definitions

```move
module arena::cosmetic_nft {
    use std::string::String;
    use std::signer;
    use std::vector;
    use std::error;
    use std::option::{Self, Option};
    use std::ed25519;
    use initia_std::table::{Self, Table};
    use initia_std::event;

    // =========================================================================
    // Error codes
    // =========================================================================
    const E_NOT_ADMIN: u64 = 200;
    const E_COSMETIC_NOT_FOUND: u64 = 201;
    const E_NOT_OWNER: u64 = 202;
    const E_BADGE_NOT_TRANSFERABLE: u64 = 203;
    const E_INVALID_COSMETIC_TYPE: u64 = 204;
    const E_INVALID_SIGNATURE: u64 = 205;
    const E_BADGE_ALREADY_EARNED: u64 = 206;
    const E_DEFAULTS_ALREADY_MINTED: u64 = 207;
    const E_INVALID_SLOT: u64 = 208;

    // =========================================================================
    // Constants: Cosmetic Types
    // =========================================================================
    const TYPE_CHARACTER_SKIN: u8 = 0;
    const TYPE_EMOTE: u8 = 1;
    const TYPE_ARENA_THEME: u8 = 2;
    const TYPE_TITLE: u8 = 3;
    const TYPE_BADGE: u8 = 4;
    const COSMETIC_TYPE_COUNT: u8 = 5;

    // =========================================================================
    // Constants: Badge Types (milestone identifiers)
    // =========================================================================
    const BADGE_10_WINS: u64 = 1;
    const BADGE_50_WINS: u64 = 2;
    const BADGE_100_WINS: u64 = 3;
    const BADGE_FIRST_TOURNAMENT: u64 = 4;
    const BADGE_10_KILL_STREAK: u64 = 5;

    // =========================================================================
    // Structs
    // =========================================================================

    /// Immutable metadata for a cosmetic item.
    struct CosmeticMetadata has store, copy, drop {
        name: String,             // display name, e.g. "Shadow Operative"
        description: String,      // flavor text
        image_uri: String,        // URI to preview image
        rarity: u8,               // 0=Common, 1=Uncommon, 2=Rare, 3=Epic, 4=Legendary
    }

    /// Mutable properties that track cosmetic usage.
    struct CosmeticMutableStats has store, copy, drop {
        times_equipped: u64,          // how many times this has been equipped
        matches_played_with: u64,     // matches played while equipped
    }

    /// The core cosmetic NFT resource.
    /// Has `store` + `key` but NOT `copy` or `drop`.
    struct CosmeticNFT has store, key {
        cosmetic_id: u64,             // globally unique auto-incrementing ID
        cosmetic_type: u8,            // TYPE_CHARACTER_SKIN..TYPE_BADGE (0-4)
        item_id: u64,                 // type-specific item identifier (e.g., skin_id, emote_id)
        owner: address,
        metadata: CosmeticMetadata,
        stats: CosmeticMutableStats,
        is_soulbound: bool,           // true for badges -- cannot be transferred
    }

    /// Per-player cosmetic inventory and equipped loadout.
    struct PlayerCosmetics has key {
        /// All cosmetic IDs owned by this player.
        owned_cosmetic_ids: vector<u64>,
        /// Equipped cosmetic ID per type slot.
        /// Index: 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title.
        /// Badges (index 4) are always "displayed" if owned -- no equip toggle.
        equipped: vector<Option<u64>>,  // length == 4 (badges excluded from equip)
        /// IDs of all earned badges (separate tracking for easy display).
        earned_badge_ids: vector<u64>,
        /// Badge types already earned (to prevent duplicate badge minting).
        earned_badge_types: vector<u64>,
        /// Whether default cosmetics have been minted.
        defaults_minted: bool,
    }

    /// Global cosmetic registry. Stored at module deployer address.
    struct CosmeticRegistry has key {
        admin: address,
        next_cosmetic_id: u64,
        cosmetics: Table<u64, CosmeticNFT>,   // cosmetic_id -> CosmeticNFT
        total_cosmetics_minted: u64,
        server_public_key: vector<u8>,         // for badge minting attestation
    }

    // =========================================================================
    // Events
    // =========================================================================

    #[event]
    struct CosmeticMintedEvent has drop, store {
        cosmetic_id: u64,
        cosmetic_type: u8,
        item_id: u64,
        owner: address,
        is_soulbound: bool,
    }

    #[event]
    struct CosmeticEquippedEvent has drop, store {
        cosmetic_id: u64,
        cosmetic_type: u8,
        player: address,
    }

    #[event]
    struct CosmeticTransferredEvent has drop, store {
        cosmetic_id: u64,
        from: address,
        to: address,
    }

    #[event]
    struct BadgeEarnedEvent has drop, store {
        cosmetic_id: u64,
        badge_type: u64,
        player: address,
        badge_name: String,
    }

    // =========================================================================
    // init_module
    // =========================================================================

    fun init_module(deployer: &signer) {
        let deployer_addr = signer::address_of(deployer);
        move_to(deployer, CosmeticRegistry {
            admin: deployer_addr,
            next_cosmetic_id: 1,
            cosmetics: table::new<u64, CosmeticNFT>(),
            total_cosmetics_minted: 0,
            server_public_key: vector::empty<u8>(),
        });
    }

    // =========================================================================
    // Admin functions
    // =========================================================================

    /// Set the server public key for badge minting attestation.
    public entry fun set_server_key(
        admin: &signer,
        public_key_bytes: vector<u8>,
    ) acquires CosmeticRegistry {
        let registry = borrow_global_mut<CosmeticRegistry>(@arena);
        assert!(signer::address_of(admin) == registry.admin, error::permission_denied(E_NOT_ADMIN));
        registry.server_public_key = public_key_bytes;
    }

    /// Admin-only mint for any cosmetic type.
    /// For badges, set is_soulbound = true.
    public entry fun mint_cosmetic(
        admin: &signer,
        recipient: address,
        cosmetic_type: u8,
        item_id: u64,
        name: String,
        description: String,
        image_uri: String,
        rarity: u8,
        is_soulbound: bool,
    ) acquires CosmeticRegistry, PlayerCosmetics {
        let registry = borrow_global_mut<CosmeticRegistry>(@arena);
        assert!(signer::address_of(admin) == registry.admin, error::permission_denied(E_NOT_ADMIN));
        assert!(cosmetic_type < COSMETIC_TYPE_COUNT, error::invalid_argument(E_INVALID_COSMETIC_TYPE));

        let cosmetic_id = mint_internal(
            registry,
            recipient,
            cosmetic_type,
            item_id,
            name,
            description,
            image_uri,
            rarity,
            is_soulbound,
        );

        // If badge, add to player's badge tracking
        if (cosmetic_type == TYPE_BADGE) {
            let player_cosmetics = borrow_global_mut<PlayerCosmetics>(recipient);
            vector::push_back(&mut player_cosmetics.earned_badge_ids, cosmetic_id);
            vector::push_back(&mut player_cosmetics.earned_badge_types, item_id);
        };
    }

    // =========================================================================
    // Player functions
    // =========================================================================

    /// Mint the default cosmetic set for a new player. Idempotent.
    /// Mints: 1 CharacterSkin (Recruit), 1 Emote (Wave), 1 ArenaTheme (Industrial), 1 Title (Rookie).
    /// Does NOT mint any badges.
    public entry fun batch_mint_defaults(
        player: &signer,
    ) acquires CosmeticRegistry, PlayerCosmetics {
        let player_addr = signer::address_of(player);
        ensure_player_cosmetics_exists(player);

        let player_cosmetics = borrow_global_mut<PlayerCosmetics>(player_addr);
        if (player_cosmetics.defaults_minted) {
            return // idempotent
        };

        let registry = borrow_global_mut<CosmeticRegistry>(@arena);

        // Default CharacterSkin: "Recruit"
        let skin_id = mint_internal(
            registry, player_addr,
            TYPE_CHARACTER_SKIN, 0,
            std::string::utf8(b"Recruit"),
            std::string::utf8(b"Standard issue combat gear"),
            std::string::utf8(b""),
            0, // Common
            false,
        );
        vector::push_back(&mut player_cosmetics.owned_cosmetic_ids, skin_id);
        let skin_slot = vector::borrow_mut(&mut player_cosmetics.equipped, 0);
        *skin_slot = option::some(skin_id);

        // Default Emote: "Wave"
        let emote_id = mint_internal(
            registry, player_addr,
            TYPE_EMOTE, 0,
            std::string::utf8(b"Wave"),
            std::string::utf8(b"A friendly greeting"),
            std::string::utf8(b""),
            0,
            false,
        );
        vector::push_back(&mut player_cosmetics.owned_cosmetic_ids, emote_id);
        let emote_slot = vector::borrow_mut(&mut player_cosmetics.equipped, 1);
        *emote_slot = option::some(emote_id);

        // Default ArenaTheme: "Industrial"
        let theme_id = mint_internal(
            registry, player_addr,
            TYPE_ARENA_THEME, 0,
            std::string::utf8(b"Industrial"),
            std::string::utf8(b"Gritty factory floor arena"),
            std::string::utf8(b""),
            0,
            false,
        );
        vector::push_back(&mut player_cosmetics.owned_cosmetic_ids, theme_id);
        let theme_slot = vector::borrow_mut(&mut player_cosmetics.equipped, 2);
        *theme_slot = option::some(theme_id);

        // Default Title: "Rookie"
        let title_id = mint_internal(
            registry, player_addr,
            TYPE_TITLE, 0,
            std::string::utf8(b"Rookie"),
            std::string::utf8(b"Every legend starts somewhere"),
            std::string::utf8(b""),
            0,
            false,
        );
        vector::push_back(&mut player_cosmetics.owned_cosmetic_ids, title_id);
        let title_slot = vector::borrow_mut(&mut player_cosmetics.equipped, 3);
        *title_slot = option::some(title_id);

        player_cosmetics.defaults_minted = true;
    }

    /// Equip a cosmetic to its type slot.
    /// Slot index: 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title.
    /// Badges cannot be equipped/unequipped (they are always displayed).
    public entry fun equip_cosmetic(
        player: &signer,
        cosmetic_id: u64,
    ) acquires CosmeticRegistry, PlayerCosmetics {
        let player_addr = signer::address_of(player);
        let registry = borrow_global<CosmeticRegistry>(@arena);

        assert!(
            table::contains(&registry.cosmetics, cosmetic_id),
            error::not_found(E_COSMETIC_NOT_FOUND)
        );
        let cosmetic = table::borrow(&registry.cosmetics, cosmetic_id);
        assert!(cosmetic.owner == player_addr, error::permission_denied(E_NOT_OWNER));
        assert!(
            cosmetic.cosmetic_type != TYPE_BADGE,
            error::invalid_argument(E_INVALID_SLOT) // badges are always displayed
        );

        let slot_index = (cosmetic.cosmetic_type as u64);
        let cosmetic_type = cosmetic.cosmetic_type;

        let player_cosmetics = borrow_global_mut<PlayerCosmetics>(player_addr);
        let slot = vector::borrow_mut(&mut player_cosmetics.equipped, slot_index);
        *slot = option::some(cosmetic_id);

        // Increment times_equipped
        let cosmetic_mut = table::borrow_mut(
            &mut borrow_global_mut<CosmeticRegistry>(@arena).cosmetics,
            cosmetic_id
        );
        cosmetic_mut.stats.times_equipped = cosmetic_mut.stats.times_equipped + 1;

        event::emit(CosmeticEquippedEvent {
            cosmetic_id,
            cosmetic_type,
            player: player_addr,
        });
    }

    /// Unequip a cosmetic from a type slot.
    /// Slot: 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title.
    public entry fun unequip_cosmetic(
        player: &signer,
        slot: u8,
    ) acquires PlayerCosmetics {
        let player_addr = signer::address_of(player);
        assert!((slot as u64) < 4, error::invalid_argument(E_INVALID_SLOT));

        let player_cosmetics = borrow_global_mut<PlayerCosmetics>(player_addr);
        let equip_slot = vector::borrow_mut(&mut player_cosmetics.equipped, (slot as u64));
        *equip_slot = option::none();
    }

    /// Transfer a cosmetic to another player.
    /// Badges (soulbound) CANNOT be transferred.
    public entry fun transfer_cosmetic(
        from: &signer,
        to: address,
        cosmetic_id: u64,
    ) acquires CosmeticRegistry, PlayerCosmetics {
        let from_addr = signer::address_of(from);
        let registry = borrow_global_mut<CosmeticRegistry>(@arena);

        assert!(
            table::contains(&registry.cosmetics, cosmetic_id),
            error::not_found(E_COSMETIC_NOT_FOUND)
        );

        let cosmetic = table::borrow_mut(&mut registry.cosmetics, cosmetic_id);
        assert!(cosmetic.owner == from_addr, error::permission_denied(E_NOT_OWNER));
        assert!(!cosmetic.is_soulbound, error::permission_denied(E_BADGE_NOT_TRANSFERABLE));

        let cosmetic_type = cosmetic.cosmetic_type;

        // Auto-unequip from sender
        let from_cosmetics = borrow_global_mut<PlayerCosmetics>(from_addr);
        if (cosmetic_type < TYPE_BADGE) { // only non-badge types have equip slots
            let slot = vector::borrow_mut(
                &mut from_cosmetics.equipped,
                (cosmetic_type as u64)
            );
            if (option::is_some(slot) && *option::borrow(slot) == cosmetic_id) {
                *slot = option::none();
            };
        };

        // Remove from sender's owned list
        let (found, idx) = vector::index_of(&from_cosmetics.owned_cosmetic_ids, &cosmetic_id);
        if (found) {
            vector::remove(&mut from_cosmetics.owned_cosmetic_ids, idx);
        };

        // Update owner
        cosmetic.owner = to;

        // Add to recipient (ensure their cosmetics struct exists)
        // Note: same pattern issue as weapon_nft -- use global table for non-signer recipients
        let to_cosmetics = borrow_global_mut<PlayerCosmetics>(to);
        vector::push_back(&mut to_cosmetics.owned_cosmetic_ids, cosmetic_id);

        event::emit(CosmeticTransferredEvent {
            cosmetic_id,
            from: from_addr,
            to,
        });
    }

    /// Server-attested badge minting for milestone achievements.
    /// The server signs a payload proving the player reached the milestone.
    /// Each badge_type can only be earned once per player.
    public entry fun mint_badge(
        _sender: &signer,
        server_signature: vector<u8>,
        stat_data_bytes: vector<u8>,
        player: address,
        badge_type: u64,
        badge_name: String,
        badge_description: String,
        badge_image_uri: String,
        badge_rarity: u8,
    ) acquires CosmeticRegistry, PlayerCosmetics {
        // 1. Verify server signature
        let registry = borrow_global_mut<CosmeticRegistry>(@arena);
        let pk = ed25519::new_unvalidated_public_key_from_bytes(registry.server_public_key);
        let sig = ed25519::new_signature_from_bytes(server_signature);
        assert!(
            ed25519::signature_verify_strict(&sig, &pk, stat_data_bytes),
            error::permission_denied(E_INVALID_SIGNATURE)
        );

        // 2. Check player hasn't already earned this badge type
        let player_cosmetics = borrow_global_mut<PlayerCosmetics>(player);
        let (already_earned, _) = vector::index_of(&player_cosmetics.earned_badge_types, &badge_type);
        assert!(!already_earned, error::already_exists(E_BADGE_ALREADY_EARNED));

        // 3. Mint the badge
        let cosmetic_id = mint_internal(
            registry,
            player,
            TYPE_BADGE,
            badge_type,
            badge_name,
            badge_description,
            badge_image_uri,
            badge_rarity,
            true, // soulbound
        );

        // 4. Track badge
        vector::push_back(&mut player_cosmetics.owned_cosmetic_ids, cosmetic_id);
        vector::push_back(&mut player_cosmetics.earned_badge_ids, cosmetic_id);
        vector::push_back(&mut player_cosmetics.earned_badge_types, badge_type);

        event::emit(BadgeEarnedEvent {
            cosmetic_id,
            badge_type,
            player,
            badge_name,
        });
    }

    // =========================================================================
    // View functions
    // =========================================================================

    #[view]
    /// Returns all cosmetic IDs owned by a player.
    public fun get_cosmetics(player: address): vector<u64> acquires PlayerCosmetics {
        let pc = borrow_global<PlayerCosmetics>(player);
        pc.owned_cosmetic_ids
    }

    #[view]
    /// Returns the equipped cosmetic IDs per slot.
    /// Index: 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title.
    public fun get_equipped(player: address): vector<Option<u64>> acquires PlayerCosmetics {
        let pc = borrow_global<PlayerCosmetics>(player);
        pc.equipped
    }

    #[view]
    /// Returns all badge IDs earned by a player.
    public fun get_badges(player: address): vector<u64> acquires PlayerCosmetics {
        let pc = borrow_global<PlayerCosmetics>(player);
        pc.earned_badge_ids
    }

    #[view]
    /// Returns the full CosmeticNFT data for a given cosmetic_id.
    public fun get_cosmetic(cosmetic_id: u64): CosmeticNFT acquires CosmeticRegistry {
        let registry = borrow_global<CosmeticRegistry>(@arena);
        *table::borrow(&registry.cosmetics, cosmetic_id)
    }

    // =========================================================================
    // Internal helpers
    // =========================================================================

    /// Core minting logic. Returns the new cosmetic_id.
    fun mint_internal(
        registry: &mut CosmeticRegistry,
        recipient: address,
        cosmetic_type: u8,
        item_id: u64,
        name: String,
        description: String,
        image_uri: String,
        rarity: u8,
        is_soulbound: bool,
    ): u64 {
        let cosmetic_id = registry.next_cosmetic_id;
        registry.next_cosmetic_id = cosmetic_id + 1;
        registry.total_cosmetics_minted = registry.total_cosmetics_minted + 1;

        let cosmetic = CosmeticNFT {
            cosmetic_id,
            cosmetic_type,
            item_id,
            owner: recipient,
            metadata: CosmeticMetadata { name, description, image_uri, rarity },
            stats: CosmeticMutableStats {
                times_equipped: 0,
                matches_played_with: 0,
            },
            is_soulbound,
        };

        table::add(&mut registry.cosmetics, cosmetic_id, cosmetic);

        event::emit(CosmeticMintedEvent {
            cosmetic_id,
            cosmetic_type,
            item_id,
            owner: recipient,
            is_soulbound,
        });

        cosmetic_id
    }

    fun ensure_player_cosmetics_exists(player: &signer) {
        let addr = signer::address_of(player);
        if (!exists<PlayerCosmetics>(addr)) {
            let equipped = vector::empty<Option<u64>>();
            // 4 equip slots: CharacterSkin, Emote, ArenaTheme, Title
            let i: u8 = 0;
            while (i < 4) {
                vector::push_back(&mut equipped, option::none());
                i = i + 1;
            };
            move_to(player, PlayerCosmetics {
                owned_cosmetic_ids: vector::empty<u64>(),
                equipped,
                earned_badge_ids: vector::empty<u64>(),
                earned_badge_types: vector::empty<u64>(),
                defaults_minted: false,
            });
        };
    }
}
```

---

### 2. Character Skin Rendering in Phaser 3

#### How Sprite Overlay Works

Character skins do not change the character's physics body, hitbox, or animation timing. They only swap the texture used for rendering. All character skins share the same sprite atlas frame layout:

```
Frame naming convention:
  {skin_key}_{direction}_{action}_{frame}
  e.g., "recruit_right_run_03", "shadow_left_jump_01"

Directions: left, right
Actions: idle, run, jump, fall, shoot, die
Frames: 01-08 (depending on animation)
```

Every skin atlas must have the exact same frame names (minus the skin_key prefix) and the exact same frame dimensions. This guarantees consistent hitboxes.

#### File Location

```
apps/client/src/game/systems/CharacterSkinSystem.ts
apps/client/src/config/characterSkins.ts
```

#### Skin Configuration

```typescript
// apps/client/src/config/characterSkins.ts

export interface CharacterSkinDef {
  itemId: number;       // matches CosmeticNFT.item_id
  name: string;
  rarity: number;
  atlasKey: string;     // Phaser texture atlas key
  skinPrefix: string;   // prefix for frame names in the atlas
  thumbnailFrame: string; // frame to show in lobby preview
}

export const CHARACTER_SKINS: CharacterSkinDef[] = [
  {
    itemId: 0,
    name: "Recruit",
    rarity: 0,
    atlasKey: "characters",
    skinPrefix: "recruit",
    thumbnailFrame: "recruit_right_idle_01",
  },
  {
    itemId: 1,
    name: "Shadow Operative",
    rarity: 2,
    atlasKey: "characters",
    skinPrefix: "shadow",
    thumbnailFrame: "shadow_right_idle_01",
  },
  {
    itemId: 2,
    name: "Neon Phantom",
    rarity: 4,
    atlasKey: "characters",
    skinPrefix: "neon",
    thumbnailFrame: "neon_right_idle_01",
  },
];
```

#### Skin Application in Phaser

```typescript
// apps/client/src/game/systems/CharacterSkinSystem.ts

import { CHARACTER_SKINS } from "../../config/characterSkins";

/**
 * Given a player's equipped skin item_id, returns the atlas key and
 * frame prefix to use for that player's character sprite.
 *
 * Called once when a player joins a match room. The sprite's texture
 * is set and all animations are rebuilt with the new prefix.
 */
export function applySkinToCharacter(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  equippedSkinItemId: number | null
): void {
  const skin = CHARACTER_SKINS.find(
    (s) => s.itemId === (equippedSkinItemId ?? 0)
  ) ?? CHARACTER_SKINS[0]; // fallback to Recruit

  const prefix = skin.skinPrefix;
  const atlasKey = skin.atlasKey;

  // Rebuild all animations with the new skin prefix
  const animations = [
    { key: "idle",  frames: generateFrames(atlasKey, prefix, "idle", 4) },
    { key: "run",   frames: generateFrames(atlasKey, prefix, "run", 8) },
    { key: "jump",  frames: generateFrames(atlasKey, prefix, "jump", 4) },
    { key: "fall",  frames: generateFrames(atlasKey, prefix, "fall", 2) },
    { key: "shoot", frames: generateFrames(atlasKey, prefix, "shoot", 3) },
    { key: "die",   frames: generateFrames(atlasKey, prefix, "die", 6) },
  ];

  for (const anim of animations) {
    const animKey = `player_${sprite.getData("playerId")}_${anim.key}`;
    if (scene.anims.exists(animKey)) {
      scene.anims.remove(animKey);
    }
    scene.anims.create({
      key: animKey,
      frames: anim.frames,
      frameRate: anim.key === "run" ? 12 : 8,
      repeat: anim.key === "die" ? 0 : -1,
    });
  }

  // Apply the idle animation
  sprite.play(`player_${sprite.getData("playerId")}_idle`);
}

function generateFrames(
  atlasKey: string,
  skinPrefix: string,
  action: string,
  count: number
): Phaser.Types.Animations.AnimationFrame[] {
  const frames: Phaser.Types.Animations.AnimationFrame[] = [];
  for (let i = 1; i <= count; i++) {
    frames.push({
      key: atlasKey,
      frame: `${skinPrefix}_right_${action}_${String(i).padStart(2, "0")}`,
    });
  }
  return frames;
}
```

---

### 3. Emote System

#### In-Match Emote Playback

Emotes are short animations played above the character sprite. The Colyseus server broadcasts emote events to all players in the room.

```typescript
// apps/client/src/game/systems/EmoteSystem.ts

export interface EmoteDef {
  itemId: number;
  name: string;
  atlasKey: string;
  animFramePrefix: string;
  frameCount: number;
  durationMs: number;
}

export const EMOTES: EmoteDef[] = [
  { itemId: 0, name: "Wave",  atlasKey: "emotes", animFramePrefix: "emote_wave",  frameCount: 6, durationMs: 1000 },
  { itemId: 1, name: "Taunt", atlasKey: "emotes", animFramePrefix: "emote_taunt", frameCount: 8, durationMs: 1200 },
  { itemId: 2, name: "GG",    atlasKey: "emotes", animFramePrefix: "emote_gg",    frameCount: 4, durationMs: 800 },
];

/**
 * Play an emote animation above a character sprite.
 * Called when the server broadcasts an emote event.
 */
export function playEmote(
  scene: Phaser.Scene,
  characterSprite: Phaser.GameObjects.Sprite,
  emoteItemId: number
): void {
  const emote = EMOTES.find((e) => e.itemId === emoteItemId) ?? EMOTES[0];

  // Create a temporary sprite above the character
  const emoteSprite = scene.add.sprite(
    characterSprite.x,
    characterSprite.y - 48, // above the character's head
    emote.atlasKey,
    `${emote.animFramePrefix}_01`
  );
  emoteSprite.setDepth(characterSprite.depth + 1);

  // Create and play the emote animation
  const animKey = `emote_${emote.itemId}_${Date.now()}`;
  scene.anims.create({
    key: animKey,
    frames: scene.anims.generateFrameNames(emote.atlasKey, {
      prefix: `${emote.animFramePrefix}_`,
      start: 1,
      end: emote.frameCount,
      zeroPad: 2,
    }),
    frameRate: (emote.frameCount / emote.durationMs) * 1000,
    repeat: 0,
  });

  emoteSprite.play(animKey);
  emoteSprite.on("animationcomplete", () => {
    emoteSprite.destroy();
    scene.anims.remove(animKey);
  });
}
```

#### Server-Side Emote Cooldown

```typescript
// services/server/src/rooms/ArenaRoom.ts (emote handling excerpt)

const EMOTE_COOLDOWN_MS = 3000;
const lastEmoteTime: Map<string, number> = new Map();

function handleEmoteRequest(room: ArenaRoom, client: Client, emoteItemId: number) {
  const now = Date.now();
  const lastTime = lastEmoteTime.get(client.sessionId) ?? 0;

  if (now - lastTime < EMOTE_COOLDOWN_MS) {
    return; // cooldown not elapsed, silently ignore
  }

  lastEmoteTime.set(client.sessionId, now);

  // Broadcast to all clients in the room
  room.broadcast("emote", {
    playerId: client.sessionId,
    emoteItemId,
  });
}
```

---

### 4. Achievement Badges: Milestone Definitions

#### Badge Configuration

```typescript
// services/server/src/config/badges.ts

export interface BadgeDef {
  badgeType: number;    // matches BADGE_* constants in Move contract
  name: string;
  description: string;
  rarity: number;
  imageUri: string;
  condition: (stats: PlayerStats) => boolean;
}

export interface PlayerStats {
  totalWins: number;
  totalLosses: number;
  totalMatches: number;
  eloRating: number;
  currentWinStreak: number; // tracked server-side, not on-chain for MVP
  tournamentWins: number;
}

export const BADGES: BadgeDef[] = [
  {
    badgeType: 1,
    name: "Warrior",
    description: "Win 10 matches",
    rarity: 1, // Uncommon
    imageUri: "",
    condition: (s) => s.totalWins >= 10,
  },
  {
    badgeType: 2,
    name: "Veteran",
    description: "Win 50 matches",
    rarity: 2, // Rare
    imageUri: "",
    condition: (s) => s.totalWins >= 50,
  },
  {
    badgeType: 3,
    name: "Centurion",
    description: "Win 100 matches",
    rarity: 3, // Epic
    imageUri: "",
    condition: (s) => s.totalWins >= 100,
  },
  {
    badgeType: 4,
    name: "Tournament Victor",
    description: "Win your first tournament",
    rarity: 3, // Epic
    imageUri: "",
    condition: (s) => s.tournamentWins >= 1,
  },
  {
    badgeType: 5,
    name: "Unstoppable",
    description: "Achieve a 10-kill streak in a single round",
    rarity: 4, // Legendary
    imageUri: "",
    condition: (s) => s.currentWinStreak >= 10, // repurposed for kill streak check
  },
];
```

#### Server-Side Badge Check (Post-Match)

```typescript
// services/server/src/match/checkBadges.ts

import { BADGES, PlayerStats } from "../config/badges";
import { ed25519 } from "@noble/ed25519";
import { MsgExecute } from "@initia/initia.proto/initia/move/v1/tx";
import { bcs } from "@initia/initia.js";

const SERVER_PRIVATE_KEY = process.env.MATCH_SERVER_ED25519_PRIVATE_KEY!;
const MODULE_ADDRESS = process.env.MOVE_MODULE_ADDRESS!;

/**
 * After each match, check if the winning player earned any new badges.
 * If so, sign an attestation and prepare the mint_badge transaction.
 *
 * @param playerAddress - bech32 address of the player to check
 * @param stats - current player stats (from chain + server state)
 * @param earnedBadgeTypes - badge types already earned (from chain)
 * @returns Array of MsgExecute messages for badge minting, or empty array
 */
export async function checkAndPrepareBadgeMints(
  playerAddress: string,
  stats: PlayerStats,
  earnedBadgeTypes: number[]
): Promise<Array<{ typeUrl: string; value: any }>> {
  const newBadges = BADGES.filter(
    (badge) =>
      badge.condition(stats) && !earnedBadgeTypes.includes(badge.badgeType)
  );

  const messages: Array<{ typeUrl: string; value: any }> = [];

  for (const badge of newBadges) {
    // Serialize attestation data: player address + badge type + timestamp
    const statDataBytes = new Uint8Array([
      ...bcs.address().serialize(playerAddress),
      ...bcs.u64().serialize(BigInt(badge.badgeType)),
      ...bcs.u64().serialize(BigInt(Math.floor(Date.now() / 1000))),
    ]);

    const privateKeyBytes = Buffer.from(SERVER_PRIVATE_KEY, "hex");
    const signature = await ed25519.sign(statDataBytes, privateKeyBytes);

    messages.push({
      typeUrl: "/initia.move.v1.MsgExecute",
      value: MsgExecute.fromPartial({
        sender: playerAddress, // submitted via player's Ghost Wallet
        moduleAddress: MODULE_ADDRESS,
        moduleName: "cosmetic_nft",
        functionName: "mint_badge",
        typeArgs: [],
        args: [
          bcs.bytes(64).serialize(signature),
          bcs.bytes(statDataBytes.length).serialize(statDataBytes),
          bcs.address().serialize(playerAddress),
          bcs.u64().serialize(BigInt(badge.badgeType)),
          bcs.string().serialize(badge.name),
          bcs.string().serialize(badge.description),
          bcs.string().serialize(badge.imageUri),
          bcs.u8().serialize(badge.rarity),
        ],
      }),
    });
  }

  return messages;
}
```

---

### 5. Title Display System

Titles are text strings rendered above the character's name in-match. The title comes from the equipped Title cosmetic.

```typescript
// apps/client/src/config/titles.ts

export interface TitleDef {
  itemId: number;
  name: string;       // the title text displayed above the character
  rarity: number;
  color: string;      // hex color for the title text
}

export const TITLES: TitleDef[] = [
  { itemId: 0, name: "Rookie",       rarity: 0, color: "#AAAAAA" },
  { itemId: 1, name: "Veteran",      rarity: 1, color: "#4CAF50" },
  { itemId: 2, name: "Champion",     rarity: 2, color: "#2196F3" },
  { itemId: 3, name: "Sniper Elite", rarity: 3, color: "#9C27B0" },
  { itemId: 4, name: "Centurion",    rarity: 4, color: "#FF9800" },
];
```

```typescript
// apps/client/src/game/ui/PlayerNameplate.ts

import { TITLES } from "../../config/titles";

/**
 * Renders a nameplate above a character sprite:
 *   [Title]
 *   PlayerName
 *
 * The title is determined by the player's equipped Title cosmetic.
 */
export function createNameplate(
  scene: Phaser.Scene,
  characterSprite: Phaser.GameObjects.Sprite,
  playerName: string,
  equippedTitleItemId: number | null
): Phaser.GameObjects.Container {
  const container = scene.add.container(characterSprite.x, characterSprite.y - 60);

  // Title text (above name)
  if (equippedTitleItemId !== null) {
    const titleDef = TITLES.find((t) => t.itemId === equippedTitleItemId);
    if (titleDef) {
      const titleText = scene.add.text(0, -12, titleDef.name, {
        fontSize: "10px",
        color: titleDef.color,
        fontStyle: "bold",
        align: "center",
      });
      titleText.setOrigin(0.5);
      container.add(titleText);
    }
  }

  // Player name text
  const nameText = scene.add.text(0, 0, playerName, {
    fontSize: "12px",
    color: "#FFFFFF",
    align: "center",
  });
  nameText.setOrigin(0.5);
  container.add(nameText);

  container.setDepth(1000); // above all game sprites
  return container;
}
```

---

### 6. Frontend: Cosmetics Inventory UI

#### File Location

```
apps/client/src/hooks/useCosmetics.ts
apps/client/src/components/lobby/CosmeticsPanel.tsx
apps/client/src/components/lobby/BadgeShowcase.tsx
```

#### Hook: `useCosmetics`

```typescript
// apps/client/src/hooks/useCosmetics.ts

import { useState, useEffect, useCallback } from "react";
import { useInterwovenKit } from "@initia/interwovenkit-react";
import { MsgExecute } from "@initia/initia.proto/initia/move/v1/tx";
import { RESTClient } from "@initia/initia.js";

const CHAIN_ID = import.meta.env.VITE_CHAIN_ID;
const MODULE_ADDRESS = import.meta.env.VITE_MODULE_ADDRESS;
const NATIVE_DENOM = import.meta.env.VITE_NATIVE_DENOM || "umin";
const REST_URL = import.meta.env.VITE_REST_URL || "http://localhost:1317";

const client = new RESTClient(REST_URL);

export function useCosmetics() {
  const { initiaAddress, requestTxSync, autoSign } = useInterwovenKit();
  const [cosmetics, setCosmetics] = useState<any[]>([]);
  const [equipped, setEquipped] = useState<(number | null)[]>([null, null, null, null]);
  const [badges, setBadges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const isAutoSignEnabled = autoSign.isEnabledByChain[CHAIN_ID] ?? false;

  const fetchCosmetics = useCallback(async () => {
    if (!initiaAddress) return;
    setLoading(true);
    try {
      const cosmeticsResult = await client.move.viewFunction(
        MODULE_ADDRESS, "cosmetic_nft", "get_cosmetics", [], [initiaAddress]
      );
      const equippedResult = await client.move.viewFunction(
        MODULE_ADDRESS, "cosmetic_nft", "get_equipped", [], [initiaAddress]
      );
      const badgesResult = await client.move.viewFunction(
        MODULE_ADDRESS, "cosmetic_nft", "get_badges", [], [initiaAddress]
      );
      // Parse results and update state...
    } catch (err) {
      console.error("Failed to fetch cosmetics:", err);
    } finally {
      setLoading(false);
    }
  }, [initiaAddress]);

  useEffect(() => { fetchCosmetics(); }, [fetchCosmetics]);

  const mintDefaults = useCallback(async () => {
    if (!initiaAddress) return;
    await requestTxSync({
      chainId: CHAIN_ID,
      autoSign: isAutoSignEnabled,
      feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
      messages: [{
        typeUrl: "/initia.move.v1.MsgExecute",
        value: MsgExecute.fromPartial({
          sender: initiaAddress,
          moduleAddress: MODULE_ADDRESS,
          moduleName: "cosmetic_nft",
          functionName: "batch_mint_defaults",
          typeArgs: [],
          args: [],
        }),
      }],
    });
    await fetchCosmetics();
  }, [initiaAddress, requestTxSync, isAutoSignEnabled, fetchCosmetics]);

  const equipCosmetic = useCallback(async (cosmeticId: number) => {
    if (!initiaAddress) return;
    await requestTxSync({
      chainId: CHAIN_ID,
      autoSign: isAutoSignEnabled,
      feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
      messages: [{
        typeUrl: "/initia.move.v1.MsgExecute",
        value: MsgExecute.fromPartial({
          sender: initiaAddress,
          moduleAddress: MODULE_ADDRESS,
          moduleName: "cosmetic_nft",
          functionName: "equip_cosmetic",
          typeArgs: [],
          args: [
            new Uint8Array(new BigUint64Array([BigInt(cosmeticId)]).buffer),
          ],
        }),
      }],
    });
    await fetchCosmetics();
  }, [initiaAddress, requestTxSync, isAutoSignEnabled, fetchCosmetics]);

  return {
    cosmetics,
    equipped,
    badges,
    loading,
    mintDefaults,
    equipCosmetic,
    fetchCosmetics,
  };
}
```

---

### 7. Free-to-Play Guarantee

The free-to-play guarantee is enforced at multiple levels:

1. **Contract level:** `batch_mint_defaults` is callable by any player (no admin gate) and mints a full set of Common cosmetics for free (gas is covered by auto-signing feegrant).
2. **Frontend level:** The client auto-detects empty inventory on first login and calls `batch_mint_defaults` before showing the lobby.
3. **Game server level:** If a player joins a match with no equipped skin, the server defaults to the "Recruit" skin with itemId 0. No error, no rejection.
4. **Design level:** No gameplay mechanic is locked behind cosmetic ownership. All weapons, maps, and game modes are available to all players.

```
First Login Flow:
  1. Player connects wallet
  2. Frontend calls get_cosmetics(address) -> empty
  3. Frontend calls batch_mint_defaults() -> auto-signed, no popup
  4. Frontend calls get_cosmetics(address) -> returns default set
  5. Frontend renders lobby with defaults equipped
  6. Player can play immediately
  
Total blockchain interaction: 1 auto-signed tx (invisible to player)
```

---

### 8. Deployment

The `cosmetic_nft` module is part of the same `arena` Move package as `match_registry` and `weapon_nft`. A single deployment command deploys all three modules.

```bash
cd contracts/arena

minitiad move build --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

minitiad move test --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

minitiad move deploy --build \
  --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS \
  --from gas-station \
  --keyring-backend test \
  --chain-id arena-1 \
  --gas auto --gas-adjustment 1.4 --yes
```

After deployment, register the server key for badge minting:

```bash
minitiad tx move execute \
  0xYOUR_HEX_ADDRESS cosmetic_nft set_server_key \
  --from gas-station \
  --keyring-backend test \
  --chain-id arena-1 \
  --gas auto --gas-adjustment 1.4 --yes \
  --args 'hex:YOUR_ED25519_PUBLIC_KEY_HEX'
```

---

## Open Questions

- [ ] Should character skin sprite atlases be loaded lazily (only download skins for players in the current match) or eagerly (download all skins on client load)? Lazy saves bandwidth but adds loading time at match start.
- [ ] How should arena themes work technically? Options: (a) separate Phaser tilemap per theme, (b) palette swap on a single tilemap, (c) different background layers only. Option (c) is simplest for MVP.
- [ ] Should emotes be usable in the lobby as well as in-match? Adds complexity but improves social feel.
- [ ] Should there be a "preview" function that lets players see a skin on their character before equipping? This is purely frontend logic (no chain interaction) but needs UI work.
- [ ] What is the exact list of achievement milestones for MVP? Current proposal: 10 wins, 50 wins, 100 wins, first tournament, 10-kill streak. Need confirmation.
- [ ] Should badges show on the post-match result screen alongside the match recording confirmation? This requires coordinating two separate tx submissions (match recording + badge minting).

---

## Notes

- The `cosmetic_nft` and `weapon_nft` modules are intentionally separate despite having similar patterns. This keeps weapon logic (with its own stat tracking, type-specific equip slots, and gameplay adjacency) cleanly separated from general cosmetics. If they shared a module, the equip_cosmetic function would need weapon-specific branching that muddies the code.
- All cosmetics use the same `CosmeticNFT` struct regardless of type. The `cosmetic_type` field distinguishes them. This simplifies the contract at the cost of type-safety (a Title and a CharacterSkin are the same struct). For a hackathon MVP, this tradeoff is acceptable.
- Badges as soulbound tokens are a deliberate design choice. They represent personal achievement and should not be tradeable. The `is_soulbound` flag is checked in `transfer_cosmetic` to enforce this.
- The emote cooldown is server-side only. There is no on-chain rate limiting for emotes because emote usage is not recorded on-chain (only `times_equipped` and `matches_played_with` are on-chain stats).

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
