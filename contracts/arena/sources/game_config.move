/// game_config.move
///
/// Singleton GameConfig resource stored at the module deployer's address.
/// Controls the authoritative server public key (ed25519) and current season.
/// Only the admin (initial deployer) can mutate these values.
module arena::game_config {

    // -------------------------------------------------------------------------
    // Imports
    // -------------------------------------------------------------------------

    use std::signer;
    use std::error;

    // -------------------------------------------------------------------------
    // Error codes
    // -------------------------------------------------------------------------

    /// Caller is not the registered admin.
    const E_NOT_ADMIN: u64 = 1;
    /// GameConfig has already been initialised at this address.
    const E_ALREADY_INITIALIZED: u64 = 2;

    // -------------------------------------------------------------------------
    // Resource
    // -------------------------------------------------------------------------

    /// Singleton resource stored at the deployer's account.
    struct GameConfig has key {
        /// Address with admin privileges (server key rotation, season bumps).
        admin: address,
        /// 32-byte ed25519 public key of the authoritative game server.
        /// All match results must carry a valid signature produced by the
        /// corresponding private key.
        server_public_key: vector<u8>,
        /// Monotonically increasing global match counter.
        match_count: u64,
        /// Current competitive season (starts at 1, incremented by admin).
        season: u64,
    }

    // -------------------------------------------------------------------------
    // Initialisation
    // -------------------------------------------------------------------------

    /// Called exactly once when the module is published.
    /// Stores a default GameConfig at the deployer's address.
    fun init_module(admin: &signer) {
        let admin_addr = signer::address_of(admin);
        assert!(
            !exists<GameConfig>(admin_addr),
            error::already_exists(E_ALREADY_INITIALIZED)
        );

        move_to(admin, GameConfig {
            admin: admin_addr,
            server_public_key: vector::empty<u8>(),
            match_count: 0u64,
            season: 1u64,
        });
    }

    // -------------------------------------------------------------------------
    // Admin mutations
    // -------------------------------------------------------------------------

    /// Replace the game server's ed25519 public key.
    /// `pubkey` must be exactly 32 bytes (raw ed25519 public key).
    public entry fun register_server_key(
        admin: &signer,
        pubkey: vector<u8>,
    ) acquires GameConfig {
        let admin_addr = signer::address_of(admin);
        let config = borrow_global_mut<GameConfig>(admin_addr);
        assert!(config.admin == admin_addr, error::permission_denied(E_NOT_ADMIN));
        config.server_public_key = pubkey;
    }

    /// Increment the season counter (resets leaderboard rankings).
    public entry fun increment_season(admin: &signer) acquires GameConfig {
        let admin_addr = signer::address_of(admin);
        let config = borrow_global_mut<GameConfig>(admin_addr);
        assert!(config.admin == admin_addr, error::permission_denied(E_NOT_ADMIN));
        config.season = config.season + 1;
    }

    /// Transfer admin rights to a new address.
    public entry fun transfer_admin(
        admin: &signer,
        new_admin: address,
    ) acquires GameConfig {
        let admin_addr = signer::address_of(admin);
        let config = borrow_global_mut<GameConfig>(admin_addr);
        assert!(config.admin == admin_addr, error::permission_denied(E_NOT_ADMIN));
        config.admin = new_admin;
    }

    // -------------------------------------------------------------------------
    // Internal helpers used by match_registry (friend-style via public fun)
    // -------------------------------------------------------------------------

    /// Increment the global match counter. Called by match_registry after a
    /// successful record_match. Returns the new total.
    public fun increment_match_count(config_addr: address): u64 acquires GameConfig {
        let config = borrow_global_mut<GameConfig>(config_addr);
        config.match_count = config.match_count + 1;
        config.match_count
    }

    // -------------------------------------------------------------------------
    // View functions
    // -------------------------------------------------------------------------

    #[view]
    /// Returns the registered ed25519 public key for the game server.
    public fun get_server_key(config_addr: address): vector<u8> acquires GameConfig {
        borrow_global<GameConfig>(config_addr).server_public_key
    }

    #[view]
    /// Returns the current admin address.
    public fun get_admin(config_addr: address): address acquires GameConfig {
        borrow_global<GameConfig>(config_addr).admin
    }

    #[view]
    /// Returns the current season number.
    public fun get_season(config_addr: address): u64 acquires GameConfig {
        borrow_global<GameConfig>(config_addr).season
    }

    #[view]
    /// Returns the total number of recorded matches.
    public fun get_match_count(config_addr: address): u64 acquires GameConfig {
        borrow_global<GameConfig>(config_addr).match_count
    }

    // -------------------------------------------------------------------------
    // Test helpers (only compiled in test mode)
    // -------------------------------------------------------------------------

    #[test_only]
    public fun init_module_for_test(admin: &signer) {
        init_module(admin);
    }

    #[test_only]
    public fun set_server_key_for_test(
        admin: &signer,
        pubkey: vector<u8>,
    ) acquires GameConfig {
        register_server_key(admin, pubkey);
    }
}
