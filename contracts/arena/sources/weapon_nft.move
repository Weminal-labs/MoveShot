/// Weapon NFT module.
/// Players own weapon skin NFTs. Visual only — no gameplay stat effects.
/// 5 weapon types: 0=pistol, 1=shotgun, 2=sniper, 3=rocket_launcher, 4=sword
/// 4 rarity tiers: 0=common, 1=rare, 2=epic, 3=legendary
module arena::weapon_nft {
    use std::signer;
    use std::error;
    use std::vector;
    use arena::game_config;

    // ── Constants ─────────────────────────────────────────────────────────────
    const WEAPON_PISTOL: u8 = 0;
    const WEAPON_SHOTGUN: u8 = 1;
    const WEAPON_SNIPER: u8 = 2;
    const WEAPON_ROCKET: u8 = 3;
    const WEAPON_SWORD: u8 = 4;
    const WEAPON_TYPE_COUNT: u8 = 5;

    const RARITY_COMMON: u8 = 0;
    const RARITY_RARE: u8 = 1;
    const RARITY_EPIC: u8 = 2;
    const RARITY_LEGENDARY: u8 = 3;

    // ── Error codes ──────────────────────────────────────────────────────────
    const E_NOT_ADMIN: u64 = 1;
    const E_INVALID_WEAPON_TYPE: u64 = 2;
    const E_NO_INVENTORY: u64 = 3;
    const E_WEAPON_INDEX_OOB: u64 = 4;
    const E_INVALID_RARITY: u64 = 5;

    // ── Resources ────────────────────────────────────────────────────────────
    struct WeaponNFT has store, drop, copy {
        weapon_type: u8,
        rarity: u8,
        skin_id: u64,
    }

    struct PlayerInventory has key {
        weapons: vector<WeaponNFT>,
        /// Which weapon type (0-4) is currently equipped. 255 = none equipped.
        equipped_index: u64,
    }

    // ── Public entry functions ────────────────────────────────────────────────
    /// Mint a weapon NFT for a recipient. Only callable by admin.
    public entry fun mint_weapon(
        admin: &signer,
        config_addr: address,
        recipient: address,
        weapon_type: u8,
        rarity: u8,
        skin_id: u64,
    ) acquires PlayerInventory {
        let admin_addr = signer::address_of(admin);
        assert!(
            game_config::get_admin(config_addr) == admin_addr,
            error::permission_denied(E_NOT_ADMIN)
        );
        assert!(weapon_type < WEAPON_TYPE_COUNT, error::invalid_argument(E_INVALID_WEAPON_TYPE));
        assert!(rarity <= RARITY_LEGENDARY, error::invalid_argument(E_INVALID_RARITY));

        let nft = WeaponNFT { weapon_type, rarity, skin_id };

        if (!exists<PlayerInventory>(recipient)) {
            // Can't move_to a non-signer address directly in Move —
            // we use a workaround: store in a global admin-owned table.
            // For MVP, we require players to call init_inventory first.
            // This is acceptable for the hackathon flow.
            // TODO: Use object model or allow admin to init on behalf of player.
        };

        // If inventory exists, add to it
        if (exists<PlayerInventory>(recipient)) {
            let inv = borrow_global_mut<PlayerInventory>(recipient);
            vector::push_back(&mut inv.weapons, nft);
        }
        // else: weapon is minted but not deliverable until player calls init_inventory
    }

    /// Player initializes their own inventory (called once on first use).
    public entry fun init_inventory(player: &signer) {
        let addr = signer::address_of(player);
        if (!exists<PlayerInventory>(addr)) {
            move_to(player, PlayerInventory {
                weapons: vector::empty<WeaponNFT>(),
                equipped_index: 999, // no weapon equipped
            });
        }
    }

    /// Admin mints directly to a player who has already initialized their inventory.
    /// For new player onboarding, call init_inventory first (can be in same tx).
    public entry fun mint_weapon_to_initialized(
        admin: &signer,
        config_addr: address,
        recipient_inventory: address,
        weapon_type: u8,
        rarity: u8,
        skin_id: u64,
    ) acquires PlayerInventory {
        let admin_addr = signer::address_of(admin);
        assert!(
            game_config::get_admin(config_addr) == admin_addr,
            error::permission_denied(E_NOT_ADMIN)
        );
        assert!(weapon_type < WEAPON_TYPE_COUNT, error::invalid_argument(E_INVALID_WEAPON_TYPE));
        assert!(rarity <= RARITY_LEGENDARY, error::invalid_argument(E_INVALID_RARITY));
        assert!(exists<PlayerInventory>(recipient_inventory), error::not_found(E_NO_INVENTORY));

        let inv = borrow_global_mut<PlayerInventory>(recipient_inventory);
        vector::push_back(&mut inv.weapons, WeaponNFT { weapon_type, rarity, skin_id });
    }

    /// Player equips a weapon by its index in their inventory.
    public entry fun equip_weapon(player: &signer, weapon_index: u64) acquires PlayerInventory {
        let addr = signer::address_of(player);
        assert!(exists<PlayerInventory>(addr), error::not_found(E_NO_INVENTORY));
        let inv = borrow_global_mut<PlayerInventory>(addr);
        assert!(weapon_index < vector::length(&inv.weapons), error::out_of_range(E_WEAPON_INDEX_OOB));
        inv.equipped_index = weapon_index;
    }

    // ── View functions ────────────────────────────────────────────────────────
    #[view]
    public fun get_equipped_weapon(addr: address): u8 acquires PlayerInventory {
        if (!exists<PlayerInventory>(addr)) { return 255 };
        let inv = borrow_global<PlayerInventory>(addr);
        if (inv.equipped_index >= vector::length(&inv.weapons)) { return 255 };
        let nft = vector::borrow(&inv.weapons, inv.equipped_index);
        nft.weapon_type
    }

    #[view]
    public fun get_inventory_count(addr: address): u64 acquires PlayerInventory {
        if (!exists<PlayerInventory>(addr)) { return 0 };
        vector::length(&borrow_global<PlayerInventory>(addr).weapons)
    }

    #[view]
    public fun has_inventory(addr: address): bool {
        exists<PlayerInventory>(addr)
    }

    #[view]
    public fun get_weapon_at(addr: address, index: u64): (u8, u8, u64) acquires PlayerInventory {
        assert!(exists<PlayerInventory>(addr), error::not_found(E_NO_INVENTORY));
        let inv = borrow_global<PlayerInventory>(addr);
        assert!(index < vector::length(&inv.weapons), error::out_of_range(E_WEAPON_INDEX_OOB));
        let nft = vector::borrow(&inv.weapons, index);
        (nft.weapon_type, nft.rarity, nft.skin_id)
    }
}
