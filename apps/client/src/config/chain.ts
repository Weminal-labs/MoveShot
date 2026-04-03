// Minitia chain configuration for MoveShot.
// All values come from environment variables with local-dev defaults.

export const CHAIN_ID = import.meta.env.VITE_CHAIN_ID || 'moveshot-1';
export const RPC_URL = import.meta.env.VITE_RPC_URL || 'http://localhost:26657';
export const REST_URL = import.meta.env.VITE_REST_URL || 'http://localhost:1317';
export const NATIVE_DENOM = import.meta.env.VITE_NATIVE_DENOM || 'umin';
export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || '0x1';
export const EXPLORER_URL = import.meta.env.VITE_EXPLORER_URL || 'https://scan.testnet.initia.xyz/initiation-2';

// InterwovenKit customChain config shape
export const MINITIA_CUSTOM_CHAIN = {
  chain_id: CHAIN_ID,
  chain_name: 'moveshot',
  pretty_name: 'MoveShot Arena',
  bech32_prefix: 'init',
  network_type: 'testnet' as const,
  apis: {
    rpc: [{ address: RPC_URL }],
    rest: [{ address: REST_URL }],
    // Local indexer if available
    ...(import.meta.env.VITE_INDEXER_URL
      ? { indexer: [{ address: import.meta.env.VITE_INDEXER_URL }] }
      : {}),
  },
  fees: {
    fee_tokens: [
      {
        denom: NATIVE_DENOM,
        fixed_min_gas_price: 0.015,
        low_gas_price: 0.015,
        average_gas_price: 0.025,
        high_gas_price: 0.04,
      },
    ],
  },
  staking: {
    staking_tokens: [{ denom: NATIVE_DENOM }],
  },
  metadata: {
    description: 'MoveShot — competitive 2D shooter on Initia Minitia',
    images: [],
    keywords: ['gaming', 'moveshot'],
    socials: {},
  },
  native_assets: [
    {
      denom: NATIVE_DENOM,
      symbol: 'MIN',
      decimals: 6,
    },
  ],
};
