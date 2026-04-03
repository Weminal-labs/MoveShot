// Contract module configuration.
// CONTRACT_ADDRESS is the deployer address (all modules share the same address).

export { CONTRACT_ADDRESS, CHAIN_ID, NATIVE_DENOM, EXPLORER_URL } from './chain';

export const MODULE_NAMES = {
  GAME_CONFIG: 'game_config',
  MATCH_REGISTRY: 'match_registry',
  PLAYER_PROFILE: 'player_profile',
  WEAPON_NFT: 'weapon_nft',
  COSMETIC_NFT: 'cosmetic_nft',
} as const;

export const FUNCTION_NAMES = {
  RECORD_MATCH: 'record_match',
  ENSURE_PROFILE: 'ensure_profile',
  INIT_INVENTORY: 'init_inventory',
  EQUIP_WEAPON: 'equip_weapon',
  INIT_COSMETICS: 'init_cosmetics',
  EQUIP_SKIN: 'equip_skin',
  EQUIP_TITLE: 'equip_title',
} as const;

export const TX_TYPE_URL = '/initia.move.v1.MsgExecute';
