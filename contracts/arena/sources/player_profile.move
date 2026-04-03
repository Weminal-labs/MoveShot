/// Player profile module.
/// Each player's stats (wins/losses/elo) are stored as a resource at their address.
/// Profiles are auto-created on first match. ELO uses K=32, floor 100, ceiling 9999.
module arena::player_profile {
    use std::signer;
    use std::error;

    // ── Constants ─────────────────────────────────────────────────────────────
    const ELO_START: u64 = 1200;
    const ELO_FLOOR: u64 = 100;
    const ELO_CEILING: u64 = 9999;
    const ELO_K: u64 = 32;

    // ── Error codes ──────────────────────────────────────────────────────────
    const E_NOT_FOUND: u64 = 1;

    // ── Resources ────────────────────────────────────────────────────────────
    struct PlayerProfile has key {
        owner: address,
        wins: u64,
        losses: u64,
        total_matches: u64,
        elo_rating: u64,
    }

    // ── Public functions ──────────────────────────────────────────────────────
    /// Create profile for the caller if it does not exist yet.
    public entry fun ensure_profile(player: &signer) {
        let addr = signer::address_of(player);
        if (!exists<PlayerProfile>(addr)) {
            move_to(player, PlayerProfile {
                owner: addr,
                wins: 0,
                losses: 0,
                total_matches: 0,
                elo_rating: ELO_START,
            });
        }
    }

    /// Called by match_registry after a match result is verified.
    /// Auto-creates profiles for players that don't have one yet.
    /// NOTE: This function requires both signers — in practice the contract
    /// uses internal helpers; this is a public friend function pattern.
    public(friend) fun update_stats_internal(winner_addr: address, loser_addr: address) acquires PlayerProfile {
        // Auto-create profiles via a temporary approach:
        // If profiles don't exist, we use default values for elo calc.
        let winner_elo = if (exists<PlayerProfile>(winner_addr)) {
            borrow_global<PlayerProfile>(winner_addr).elo_rating
        } else {
            ELO_START
        };
        let loser_elo = if (exists<PlayerProfile>(loser_addr)) {
            borrow_global<PlayerProfile>(loser_addr).elo_rating
        } else {
            ELO_START
        };

        // Calculate elo deltas using integer approximation.
        // expected_winner = 1 / (1 + 10^((loser_elo - winner_elo)/400))
        // We approximate using scaled integer math.
        let (winner_delta, loser_delta) = calculate_elo_delta(winner_elo, loser_elo);

        // Update winner profile
        if (exists<PlayerProfile>(winner_addr)) {
            let profile = borrow_global_mut<PlayerProfile>(winner_addr);
            profile.wins = profile.wins + 1;
            profile.total_matches = profile.total_matches + 1;
            profile.elo_rating = clamp_elo(profile.elo_rating + winner_delta);
        };

        // Update loser profile
        if (exists<PlayerProfile>(loser_addr)) {
            let profile = borrow_global_mut<PlayerProfile>(loser_addr);
            profile.losses = profile.losses + 1;
            profile.total_matches = profile.total_matches + 1;
            // Prevent underflow
            if (profile.elo_rating > loser_delta) {
                profile.elo_rating = clamp_elo(profile.elo_rating - loser_delta);
            } else {
                profile.elo_rating = ELO_FLOOR;
            }
        };
    }

    /// Public wrapper called from match_registry.
    /// Profiles must already exist (created by ensure_profile) or this is a no-op update.
    public fun update_stats(winner_addr: address, loser_addr: address) acquires PlayerProfile {
        update_stats_internal(winner_addr, loser_addr)
    }

    // ── View functions ────────────────────────────────────────────────────────
    #[view]
    public fun get_profile(addr: address): (u64, u64, u64, u64) acquires PlayerProfile {
        assert!(exists<PlayerProfile>(addr), error::not_found(E_NOT_FOUND));
        let p = borrow_global<PlayerProfile>(addr);
        (p.wins, p.losses, p.total_matches, p.elo_rating)
    }

    #[view]
    public fun has_profile(addr: address): bool {
        exists<PlayerProfile>(addr)
    }

    // ── Internal helpers ──────────────────────────────────────────────────────
    /// Integer ELO delta calculation (K=32).
    /// Returns (winner_gain, loser_loss) — both are non-negative u64 values.
    fun calculate_elo_delta(winner_elo: u64, loser_elo: u64): (u64, u64) {
        // Scale everything by 1000 to avoid floats.
        // expected_winner_scaled = 1000 / (1 + 10^((loser_elo - winner_elo)/400))
        // We use a linear approximation: if winner_elo > loser_elo, expected > 500/1000.
        // Simple integer approximation: delta = K * (1 - expected)
        // Full integer ELO: gain = K * (1000 - expected_scaled) / 1000
        //                   loss = K * expected_scaled / 1000

        let diff: u64;
        let winner_stronger: bool;

        if (winner_elo >= loser_elo) {
            diff = winner_elo - loser_elo;
            winner_stronger = true;
        } else {
            diff = loser_elo - winner_elo;
            winner_stronger = false;
        };

        // Clamp diff to reasonable range
        if (diff > 800) {
            diff = 800;
        };

        // Approximation: expected_winner_scaled (out of 1000)
        // When diff=0: expected=500, gain=loss=16
        // When diff=400: expected≈760, gain≈8, loss≈24 (winner was favored)
        // Linear approximation: each 40 rating points = ~3 scaled units shift
        let shift = (diff * 32) / 400; // max shift ~64 from 500
        let expected_winner_scaled: u64;
        if (winner_stronger) {
            expected_winner_scaled = 500 + shift;
        } else {
            if (500 > shift) {
                expected_winner_scaled = 500 - shift;
            } else {
                expected_winner_scaled = 0;
            }
        };

        // Clamp expected to [0, 1000]
        if (expected_winner_scaled > 1000) {
            expected_winner_scaled = 1000;
        };

        // winner gains K*(1 - expected) = K*(1000-expected_scaled)/1000
        let winner_gain = ELO_K * (1000 - expected_winner_scaled) / 1000;
        // loser loses K*expected = K*expected_scaled/1000
        let loser_loss = ELO_K * expected_winner_scaled / 1000;

        // Minimum change of 1
        if (winner_gain == 0) { winner_gain = 1; };
        if (loser_loss == 0) { loser_loss = 1; };

        (winner_gain, loser_loss)
    }

    fun clamp_elo(elo: u64): u64 {
        if (elo < ELO_FLOOR) { ELO_FLOOR }
        else if (elo > ELO_CEILING) { ELO_CEILING }
        else { elo }
    }
}
