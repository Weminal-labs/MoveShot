/// Cosmetic NFT module.
/// Players own cosmetic items: character skins, emotes, titles, badges.
/// Types: 0=character_skin, 1=emote, 2=title, 3=badge
module arena::cosmetic_nft {
    use std::signer;
    use std::error;
    use std::string::{Self, String};
    use std::vector;
    use arena::game_config;

    // ── Constants ─────────────────────────────────────────────────────────────
    const COSMETIC_SKIN: u8 = 0;
    const COSMETIC_EMOTE: u8 = 1;
    const COSMETIC_TITLE: u8 = 2;
    const COSMETIC_BADGE: u8 = 3;
    const COSMETIC_TYPE_COUNT: u8 = 4;

    const NO_EQUIPPED: u64 = 999;

    // ── Error codes ──────────────────────────────────────────────────────────
    const E_NOT_ADMIN: u64 = 1;
    const E_NO_COSMETICS: u64 = 2;
    const E_WRONG_TYPE: u64 = 3;
    const E_INDEX_OOB: u64 = 4;
    const E_INVALID_TYPE: u64 = 5;

    // ── Resources ────────────────────────────────────────────────────────────
    struct CosmeticNFT has store, drop, copy {
        cosmetic_type: u8,
        cosmetic_id: u64,
        name: String,
    }

    struct PlayerCosmetics has key {
        owned: vector<CosmeticNFT>,
        equipped_skin_index: u64,
        equipped_title_index: u64,
    }

    // ── Public entry functions ────────────────────────────────────────────────
    /// Player initializes their cosmetics storage. Called once on first use.
    public entry fun init_cosmetics(player: &signer) {
        let addr = signer::address_of(player);
        if (!exists<PlayerCosmetics>(addr)) {
            move_to(player, PlayerCosmetics {
                owned: vector::empty<CosmeticNFT>(),
                equipped_skin_index: NO_EQUIPPED,
                equipped_title_index: NO_EQUIPPED,
            });
        }
    }

    /// Admin mints a cosmetic to a player who has initialized their storage.
    public entry fun mint_cosmetic(
        admin: &signer,
        config_addr: address,
        recipient: address,
        cosmetic_type: u8,
        cosmetic_id: u64,
        name: vector<u8>,
    ) acquires PlayerCosmetics {
        let admin_addr = signer::address_of(admin);
        assert!(
            game_config::get_admin(config_addr) == admin_addr,
            error::permission_denied(E_NOT_ADMIN)
        );
        assert!(cosmetic_type < COSMETIC_TYPE_COUNT, error::invalid_argument(E_INVALID_TYPE));
        assert!(exists<PlayerCosmetics>(recipient), error::not_found(E_NO_COSMETICS));

        let cosmetics = borrow_global_mut<PlayerCosmetics>(recipient);
        vector::push_back(&mut cosmetics.owned, CosmeticNFT {
            cosmetic_type,
            cosmetic_id,
            name: string::utf8(name),
        });
    }

    /// Player equips a character skin by index.
    public entry fun equip_skin(player: &signer, index: u64) acquires PlayerCosmetics {
        let addr = signer::address_of(player);
        assert!(exists<PlayerCosmetics>(addr), error::not_found(E_NO_COSMETICS));
        let cosmetics = borrow_global_mut<PlayerCosmetics>(addr);
        assert!(index < vector::length(&cosmetics.owned), error::out_of_range(E_INDEX_OOB));
        let nft = vector::borrow(&cosmetics.owned, index);
        assert!(nft.cosmetic_type == COSMETIC_SKIN, error::invalid_argument(E_WRONG_TYPE));
        cosmetics.equipped_skin_index = index;
    }

    /// Player equips a title by index.
    public entry fun equip_title(player: &signer, index: u64) acquires PlayerCosmetics {
        let addr = signer::address_of(player);
        assert!(exists<PlayerCosmetics>(addr), error::not_found(E_NO_COSMETICS));
        let cosmetics = borrow_global_mut<PlayerCosmetics>(addr);
        assert!(index < vector::length(&cosmetics.owned), error::out_of_range(E_INDEX_OOB));
        let nft = vector::borrow(&cosmetics.owned, index);
        assert!(nft.cosmetic_type == COSMETIC_TITLE, error::invalid_argument(E_WRONG_TYPE));
        cosmetics.equipped_title_index = index;
    }

    // ── View functions ────────────────────────────────────────────────────────
    #[view]
    public fun get_equipped(addr: address): (u64, u64) acquires PlayerCosmetics {
        if (!exists<PlayerCosmetics>(addr)) { return (NO_EQUIPPED, NO_EQUIPPED) };
        let c = borrow_global<PlayerCosmetics>(addr);
        // Return equipped cosmetic IDs (not indices)
        let skin_id = if (c.equipped_skin_index != NO_EQUIPPED && c.equipped_skin_index < vector::length(&c.owned)) {
            vector::borrow(&c.owned, c.equipped_skin_index).cosmetic_id
        } else {
            0
        };
        let title_id = if (c.equipped_title_index != NO_EQUIPPED && c.equipped_title_index < vector::length(&c.owned)) {
            vector::borrow(&c.owned, c.equipped_title_index).cosmetic_id
        } else {
            0
        };
        (skin_id, title_id)
    }

    #[view]
    public fun has_cosmetics(addr: address): bool {
        exists<PlayerCosmetics>(addr)
    }

    #[view]
    public fun get_cosmetic_count(addr: address): u64 acquires PlayerCosmetics {
        if (!exists<PlayerCosmetics>(addr)) { return 0 };
        vector::length(&borrow_global<PlayerCosmetics>(addr).owned)
    }

    #[view]
    public fun get_cosmetic_at(addr: address, index: u64): (u8, u64, vector<u8>) acquires PlayerCosmetics {
        assert!(exists<PlayerCosmetics>(addr), error::not_found(E_NO_COSMETICS));
        let c = borrow_global<PlayerCosmetics>(addr);
        assert!(index < vector::length(&c.owned), error::out_of_range(E_INDEX_OOB));
        let nft = vector::borrow(&c.owned, index);
        (nft.cosmetic_type, nft.cosmetic_id, *string::bytes(&nft.name))
    }
}
