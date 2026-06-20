import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import type { Address } from "genlayer-js/types";

export const CONTRACT_ADDRESS =
  "0x4c945aB3064D58d976b63BdaF9CB75693eaE8500" as Address;

export const STUDIO_CHAIN_ID_HEX = `0x${(61999).toString(16)}`;

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export function getProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  return window.ethereum ?? null;
}

export async function connectMetaMask(): Promise<Address> {
  const provider = getProvider();
  if (!provider) {
    throw new Error("MetaMask is not installed. Install it from metamask.io to continue.");
  }
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts || accounts.length === 0) throw new Error("No accounts returned by wallet");

  // Ensure the wallet is on GenLayer Studio (chain 61999). Try switch, then add.
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: STUDIO_CHAIN_ID_HEX }],
    });
  } catch {
    try {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: STUDIO_CHAIN_ID_HEX,
            chainName: "GenLayer Studio",
            rpcUrls: ["https://studio.genlayer.com/api"],
            nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
            blockExplorerUrls: ["https://explorer-studio.genlayer.com/"],
          },
        ],
      });
    } catch (err) {
      console.warn("Could not add/switch to GenLayer Studio network", err);
    }
  }

  return accounts[0] as Address;
}

export function getReadClient() {
  return createClient({
    chain: studionet,
    endpoint: "https://studio.genlayer.com/api",
  });
}

export function getWalletClient(address: Address) {
  const provider = getProvider();
  if (!provider) throw new Error("MetaMask is not installed");
  return createClient({
    chain: studionet,
    endpoint: "https://studio.genlayer.com/api",
    account: address,
    provider: provider as never,
  });
}

export type Grant = {
  id: string;
  applicant: string;
  title: string;
  summary: string;
  requested_amount: string;
  status: string;
  score: string;
  ai_verdict: string;
  ai_rationale: string;
  reviewed: string;
  clarity?: string;
  feasibility?: string;
  impact?: string;
  relevance?: string;
  budget?: string;
};
