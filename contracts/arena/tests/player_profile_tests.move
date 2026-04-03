#[test_only]
module arena::player_profile_tests {
    use std::signer;
    use arena::player_profile;

    #[test(player = @0xCAFE)]
    fun test_ensure_profile_creates_with_default_elo(player: signer) {
        player_profile::ensure_profile(&player);
        let addr = signer::address_of(&player);
        assert!(player_profile::has_profile(addr), 1);
        let (wins, losses, total, elo) = player_profile::get_profile(addr);
        assert!(wins == 0, 2);
        assert!(losses == 0, 3);
        assert!(total == 0, 4);
        assert!(elo == 1200, 5);
    }

    #[test(player = @0xCAFE)]
    fun test_ensure_profile_idempotent(player: signer) {
        player_profile::ensure_profile(&player);
        player_profile::ensure_profile(&player); // should not abort
        let addr = signer::address_of(&player);
        assert!(player_profile::has_profile(addr), 1);
    }

    #[test(winner = @0xCAFE, loser = @0xBEEF)]
    fun test_update_stats_increments_wins_losses(winner: signer, loser: signer) {
        player_profile::ensure_profile(&winner);
        player_profile::ensure_profile(&loser);

        let winner_addr = signer::address_of(&winner);
        let loser_addr = signer::address_of(&loser);

        player_profile::update_stats(winner_addr, loser_addr);

        let (wins, losses, total, _elo) = player_profile::get_profile(winner_addr);
        assert!(wins == 1, 1);
        assert!(losses == 0, 2);
        assert!(total == 1, 3);

        let (wins2, losses2, total2, _elo2) = player_profile::get_profile(loser_addr);
        assert!(wins2 == 0, 4);
        assert!(losses2 == 1, 5);
        assert!(total2 == 1, 6);
    }

    #[test(winner = @0xCAFE, loser = @0xBEEF)]
    fun test_elo_changes_after_match(winner: signer, loser: signer) {
        player_profile::ensure_profile(&winner);
        player_profile::ensure_profile(&loser);

        let winner_addr = signer::address_of(&winner);
        let loser_addr = signer::address_of(&loser);

        player_profile::update_stats(winner_addr, loser_addr);

        let (_, _, _, winner_elo) = player_profile::get_profile(winner_addr);
        let (_, _, _, loser_elo) = player_profile::get_profile(loser_addr);

        // Winner gains elo, loser loses elo (both start at 1200)
        assert!(winner_elo > 1200, 1);
        assert!(loser_elo < 1200, 2);
        // ELO should sum to roughly the same total (K=32, equal opponents)
        // Each should gain/lose 16 from equal starting
        assert!(winner_elo == 1216, 3);
        assert!(loser_elo == 1184, 4);
    }

    #[test(addr = @0xCAFE)]
    fun test_has_profile_returns_false_for_new(addr: signer) {
        let a = signer::address_of(&addr);
        assert!(!player_profile::has_profile(a), 1);
    }
}
