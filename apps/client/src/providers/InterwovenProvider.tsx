import React from 'react';
import { InterwovenKitProvider, TESTNET, injectStyles } from '@initia/interwovenkit-react';
import InterwovenKitStyles from '@initia/interwovenkit-react/styles.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CHAIN_ID, MINITIA_CUSTOM_CHAIN } from '../config/chain';

// Inject InterwovenKit styles once (idempotent)
injectStyles(InterwovenKitStyles);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 2,
    },
  },
});

interface Props {
  children: React.ReactNode;
}

export function InterwovenProvider({ children }: Props) {
  return (
    <QueryClientProvider client={queryClient}>
      <InterwovenKitProvider
        {...TESTNET}
        enableAutoSign={true}
        defaultChainId={CHAIN_ID}
        customChain={MINITIA_CUSTOM_CHAIN}
      >
        {children}
      </InterwovenKitProvider>
    </QueryClientProvider>
  );
}
