export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<any>;
  on?: (event: string, listener: (...args: any[]) => void) => void;
  removeListener?: (event: string, listener: (...args: any[]) => void) => void;
  isMetaMask?: boolean;
  isBraveWallet?: boolean;
  isCoinbaseWallet?: boolean;
  isPhantom?: boolean;
  isRabby?: boolean;
  providers?: Eip1193Provider[];
}

interface Eip6963ProviderDetail {
  info: {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };
  provider: Eip1193Provider;
}

const announcedProviders = new Map<string, Eip6963ProviderDetail>();
let discoveryInitialized = false;

function initEip6963Discovery() {
  if (discoveryInitialized || typeof window === "undefined") return;
  discoveryInitialized = true;

  window.addEventListener("eip6963:announceProvider", ((event: CustomEvent<Eip6963ProviderDetail>) => {
    const detail = event?.detail;
    if (detail?.info?.uuid && detail?.provider) {
      announcedProviders.set(detail.info.uuid, detail);
    }
  }) as EventListener);

  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

// Start listening immediately when module loads so extensions announcing on load are captured
initEip6963Discovery();

function pickAnnouncedMetaMask(): Eip1193Provider | null {
  const list = Array.from(announcedProviders.values());
  const exactMetaMask = list.find(
    (d) =>
      d.info.rdns === "io.metamask" ||
      d.info.rdns === "io.metamask.flask" ||
      d.info.rdns === "io.metamask.mmi",
  );
  if (exactMetaMask) return exactMetaMask.provider;

  const namedMetaMask = list.find((d) => d.info.name?.toLowerCase().includes("metamask"));
  if (namedMetaMask) return namedMetaMask.provider;

  return null;
}

function pickInjectedMetaMask(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  if (!eth) return null;

  if (Array.isArray(eth.providers) && eth.providers.length > 0) {
    const pureMetaMask = eth.providers.find(
      (p) => p?.isMetaMask && !p.isBraveWallet && !p.isCoinbaseWallet && !p.isPhantom && !p.isRabby,
    );
    if (pureMetaMask) return pureMetaMask;

    const anyMetaMask = eth.providers.find((p) => p?.isMetaMask);
    if (anyMetaMask) return anyMetaMask;

    return eth.providers[0];
  }

  return eth;
}

/**
 * Synchronously checks whether MetaMask (or an EIP-1193 provider) is currently available.
 */
export function getAvailableMetaMaskProvider(): Eip1193Provider | null {
  initEip6963Discovery();
  return pickAnnouncedMetaMask() || pickInjectedMetaMask() || Array.from(announcedProviders.values())[0]?.provider || null;
}

/**
 * Discovers MetaMask via EIP-6963 first (immune to multi-wallet window.ethereum collisions),
 * then falls back to window.ethereum.providers and window.ethereum, waiting briefly if the
 * extension is still initializing.
 */
export async function findMetaMaskProvider(): Promise<Eip1193Provider | null> {
  initEip6963Discovery();

  const immediate = getAvailableMetaMaskProvider();
  if (immediate) return immediate;

  if (typeof window === "undefined") return null;

  window.dispatchEvent(new Event("eip6963:requestProvider"));

  // Wait up to 500ms for late extension injection or EIP-6963 announcement
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 50));
    const found = getAvailableMetaMaskProvider();
    if (found) return found;
  }

  return null;
}

export function extractProviderErrorCode(err: any): number | string | undefined {
  return (
    err?.code ??
    err?.error?.code ??
    err?.info?.error?.code ??
    err?.data?.originalError?.code ??
    err?.cause?.code
  );
}

export function formatMetaMaskError(err: unknown): string {
  const code = extractProviderErrorCode(err);
  if (code === 4001 || code === "ACTION_REJECTED") {
    return "Connection request was rejected in MetaMask. Click Connect MetaMask and approve the prompt.";
  }
  if (code === -32002) {
    return "A MetaMask request is already pending. Click the MetaMask extension icon in your Chrome toolbar to unlock or approve it.";
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Failed to connect MetaMask. Unlock the extension and try again.";
}
