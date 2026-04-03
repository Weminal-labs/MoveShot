/// Match registry module.
/// Stores immutable match results on-chain after verifying the game server's ed25519 signature.
/// Uses game_config to get the server public key and player_profile to update stats.
module arena::match_registry {
    use std::signer;
    use std::error;
    use std::vector;
    use std::table::{Self, Table};
    use initia_std::block;
    use initia_std::ed25519;
    use arena::game_config;
    use arena::player_profile;

    // ── Error codes ──────────────────────────────────────────────────────────
    const E_MATCH_EXISTS: u64 = 1;
    const E_INVALID_SIGNATURE: u64 = 2;
    const E_INVALID_SERVER: u64 = 3;
    const E_NOT_INITIALIZED: u64 = 4;

    // ── Resources ────────────────────────────────────────────────────────────
    struct MatchResult has store, drop {
        match_id: vector<u8>,
        winner: address,
        loser: address,
        winner_score: u64,
        loser_score: u64,
        timestamp: u64,
        signature: vector<u8>,
    }

    struct MatchRegistry has key {
        matches: Table<vector<u8>, MatchResult>,
        total_matches: u64,
    }

    // ── Init ─────────────────────────────────────────────────────────────────
    fun init_module(admin: &signer) {
        move_to(admin, MatchRegistry {
            matches: table::new(),
            total_matches: 0,
        });
    }

    // ── Public entry functions ────────────────────────────────────────────────
    /// Record a match result on-chain.
    /// The submitter is typically the winner (their auto-signed Ghost Wallet pays gas).
    /// Params:
    ///   config_addr  — address of the game_config module (same as contract deployer)
    ///   registry_addr — address of the match_registry module (same as contract deployer)
    ///   match_id     — unique match identifier (UUID bytes)
    ///   winner       — winner's bech32 address as bytes (actually just address type)
    ///   loser        — loser's address
    ///   winner_score — rounds won by winner
    ///   loser_score  — rounds won by loser
    ///   signature    — server ed25519 signature over the canonical message
    public entry fun record_match(
        submitter: &signer,
        config_addr: address,
        registry_addr: address,
        match_id: vector<u8>,
        winner: address,
        loser: address,
        winner_score: u64,
        loser_score: u64,
        signature: vector<u8>,
    ) acquires MatchRegistry {
        // Verify server key is registered
        let server_pubkey = game_config::get_server_key(config_addr);
        assert!(vector::length(&server_pubkey) > 0, error::invalid_state(E_INVALID_SERVER));

        // Build canonical message: match_id || winner || loser || winner_score || loser_score
        let message = build_message(&match_id, winner, loser, winner_score, loser_score);

        // Verify ed25519 signature
        let valid = ed25519::verify(
            &signature,
            &server_pubkey,
            &message,
        );
        assert!(valid, error::invalid_argument(E_INVALID_SIGNATURE));

        // Check for duplicate
        let registry = borrow_global_mut<MatchRegistry>(registry_addr);
        assert!(
            !table::contains(&registry.matches, match_id),
            error::already_exists(E_MATCH_EXISTS)
        );

        // Get current block time
        let (_, timestamp) = block::get_block_info();

        // Store result
        table::add(&mut registry.matches, match_id, MatchResult {
            match_id,
            winner,
            loser,
            winner_score,
            loser_score,
            timestamp,
            signature,
        });
        registry.total_matches = registry.total_matches + 1;

        // Update player profiles (auto-creates if needed via ensure logic in player_profile)
        player_profile::update_stats(winner, loser);
    }

    // ── View functions ────────────────────────────────────────────────────────
    #[view]
    public fun get_match(
        registry_addr: address,
        match_id: vector<u8>,
    ): (address, address, u64, u64, u64) acquires MatchRegistry {
        assert!(exists<MatchRegistry>(registry_addr), error::not_found(E_NOT_INITIALIZED));
        let registry = borrow_global<MatchRegistry>(registry_addr);
        assert!(table::contains(&registry.matches, match_id), error::not_found(E_MATCH_EXISTS));
        let result = table::borrow(&registry.matches, match_id);
        (result.winner, result.loser, result.winner_score, result.loser_score, result.timestamp)
    }

    #[view]
    public fun match_exists(registry_addr: address, match_id: vector<u8>): bool acquires MatchRegistry {
        if (!exists<MatchRegistry>(registry_addr)) { return false };
        let registry = borrow_global<MatchRegistry>(registry_addr);
        table::contains(&registry.matches, match_id)
    }

    #[view]
    public fun total_matches(registry_addr: address): u64 acquires MatchRegistry {
        assert!(exists<MatchRegistry>(registry_addr), error::not_found(E_NOT_INITIALIZED));
        borrow_global<MatchRegistry>(registry_addr).total_matches
    }

    // ── Internal helpers ──────────────────────────────────────────────────────
    /// Build the canonical message that the server signs.
    /// Format: match_id_len(1 byte) || match_id || winner(32 bytes) || loser(32 bytes) || winner_score(8 bytes LE) || loser_score(8 bytes LE)
    fun build_message(
        match_id: &vector<u8>,
        winner: address,
        loser: address,
        winner_score: u64,
        loser_score: u64,
    ): vector<u8> {
        let msg = vector::empty<u8>();

        // Append match_id with length prefix
        let id_len = vector::length(match_id);
        vector::push_back(&mut msg, (id_len as u8));
        vector::append(&mut msg, *match_id);

        // Append winner address bytes
        let winner_bytes = std::bcs::to_bytes(&winner);
        vector::append(&mut msg, winner_bytes);

        // Append loser address bytes
        let loser_bytes = std::bcs::to_bytes(&loser);
        vector::append(&mut msg, loser_bytes);

        // Append scores as 8-byte little-endian
        let ws_bytes = u64_to_le_bytes(winner_score);
        vector::append(&mut msg, ws_bytes);

        let ls_bytes = u64_to_le_bytes(loser_score);
        vector::append(&mut msg, ls_bytes);

        msg
    }

    fun u64_to_le_bytes(val: u64): vector<u8> {
        let bytes = vector::empty<u8>();
        let i = 0;
        while (i < 8) {
            vector::push_back(&mut bytes, ((val >> (i * 8)) & 0xFF as u8));
            i = i + 1;
        };
        bytes
    }
}
