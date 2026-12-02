'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAccount, useWriteContract, useSwitchChain } from 'wagmi';
import { keccak256, toBytes } from 'viem';
import { apiJson } from '@/lib/client';
import { PAYMENT_CHAIN, USDC } from '@/lib/chains';
import { ERC20_ABI, ERC721_ABI, ESCROW_ABI, ESCROW_ADDRESS, escrowConfigured, usdToUsdcUnits } from '@/lib/escrow';
import { ATTACH_FEE_USD, PLATFORM_FEE_ADDRESS, feeRecipientConfigured } from '@/lib/fees';
import type { NftAsset, Profile } from '@/lib/types';

interface Discovered {
  contractAddress: string;
  tokenId: string;
  name: string;
  imageUrl: string | null;
  chainId: number;
}

const STATUS_LABEL: Record<NftAsset['status'], string> = {
  wallet_verified: 'In your wallet',
  escrow_pending: 'Escrow pending',
  escrowed: 'Held by the Hut',
  released: 'Released',
  returned: 'Returned',
};

export default function NftPanel({ me }: { me: Profile }) {
  const { isConnected } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const { switchChainAsync } = useSwitchChain();
  const [nfts, setNfts] = useState<NftAsset[]>([]);
  const [discovered, setDiscovered] = useState<Discovered[]>([]);
  const [discoveryNote, setDiscoveryNote] = useState('');
  const [chainId, setChainId] = useState(8453);
  const [contract, setContract] = useState('');
  const [tokenId, setTokenId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const { nfts: mine } = await apiJson<{ nfts: NftAsset[] }>('/api/nfts');
      setNfts(mine);
    } catch {
      setNfts([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function discover() {
    setBusy(true);
    setError('');
    try {
      const data = await apiJson<{ configured: boolean; nfts: Discovered[]; note?: string }>('/api/nfts/discover');
      setDiscovered(data.nfts);
      setDiscoveryNote(data.configured ? (data.nfts.length ? '' : 'No ERC-721 NFTs found in the linked wallet on Base.') : data.note ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery failed');
    } finally {
      setBusy(false);
    }
  }

  async function attach(contractAddress: string, tid: string, chain: number, name?: string, imageUrl?: string | null) {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const { nft } = await apiJson<{ nft: NftAsset }>('/api/nfts', {
        method: 'POST',
        body: JSON.stringify({ chain_id: chain, contract_address: contractAddress, token_id: tid, name, image_url: imageUrl ?? undefined }),
      });
      setNote(`Attached ${nft.name} — ownership verified on-chain. It stays in your wallet until you hold it in escrow for a swap.`);
      setContract('');
      setTokenId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Attach failed');
    } finally {
      setBusy(false);
    }
  }

  async function payAttachFee(nft: NftAsset) {
    setBusy(true);
    setError('');
    try {
      await switchChainAsync({ chainId: PAYMENT_CHAIN.id }).catch(() => {});
      const hash = await writeContractAsync({
        address: USDC[PAYMENT_CHAIN.id],
        abi: ERC20_ABI,
        functionName: 'transfer',
        args: [PLATFORM_FEE_ADDRESS as `0x${string}`, usdToUsdcUnits(ATTACH_FEE_USD)],
      });
      await apiJson('/api/nfts', { method: 'PATCH', body: JSON.stringify({ id: nft.id, attach_fee_tx_hash: hash }) });
      setNote('Penny attach fee paid. 🌿');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message.slice(0, 300) : 'Attach fee failed');
    } finally {
      setBusy(false);
    }
  }

  async function holdInEscrow(nft: NftAsset) {
    setBusy(true);
    setError('');
    try {
      await switchChainAsync({ chainId: PAYMENT_CHAIN.id }).catch(() => {});
      await writeContractAsync({
        address: nft.contract_address as `0x${string}`,
        abi: ERC721_ABI,
        functionName: 'approve',
        args: [ESCROW_ADDRESS as `0x${string}`, BigInt(nft.token_id)],
      });
      await writeContractAsync({
        address: USDC[PAYMENT_CHAIN.id],
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [ESCROW_ADDRESS as `0x${string}`, usdToUsdcUnits(ATTACH_FEE_USD)],
      });
      const hash = await writeContractAsync({
        address: ESCROW_ADDRESS as `0x${string}`,
        abi: ESCROW_ABI,
        functionName: 'depositNFT',
        args: [keccak256(toBytes(nft.id)), nft.contract_address as `0x${string}`, BigInt(nft.token_id)],
      });
      await apiJson('/api/nfts', {
        method: 'PATCH',
        body: JSON.stringify({ id: nft.id, status: 'escrowed', escrow_ref: hash, attach_fee_tx_hash: hash }),
      });
      setNote('NFT is now held by the Hut escrow for swapping. It releases to your counterparty when the swap completes, or returns to you if you call it off.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message.slice(0, 300) : 'Escrow deposit failed');
    } finally {
      setBusy(false);
    }
  }

  async function listForSwap(nft: NftAsset) {
    setBusy(true);
    setError('');
    try {
      const { listing } = await apiJson<{ listing: { id: string } }>('/api/listings', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'offer',
          title: `NFT swap: ${nft.name}`,
          description: `Offering ${nft.name} (token #${nft.token_id}) for a service, skill, or another treasure. ${nft.status === 'escrowed' ? 'Held in Hut escrow until the swap completes.' : 'Wallet-verified; can be held in Hut escrow once we agree terms.'}`,
          category: 'Digital Goods',
          tags: ['nft', 'swap'],
          image_url: nft.image_url ?? undefined,
          trade_mode: 'either',
          remote: true,
          nft_asset_id: nft.id,
        }),
      });
      await apiJson('/api/nfts', { method: 'PATCH', body: JSON.stringify({ id: nft.id, listing_id: listing.id }) });
      setNote('Listed for swap — find it under Your listings.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not list NFT');
    } finally {
      setBusy(false);
    }
  }

  async function detach(nft: NftAsset) {
    setBusy(true);
    try {
      await apiJson(`/api/nfts?id=${nft.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Detach failed');
    } finally {
      setBusy(false);
    }
  }

  if (!me.wallet_address) {
    return (
      <section className="panel">
        <h2>🎴 My NFTs</h2>
        <p>Link a wallet (Connect wallet → sign) to attach NFTs you hold and offer them for swaps.</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>🎴 My NFTs</h2>
      <p className="panel-note">
        Attach an NFT from your linked wallet — ownership is verified on-chain. Attach fee: one penny
        ($0.01 USDC). Hold it in Hut escrow so it can swap safely for someone else&apos;s service or skill.
      </p>
      {nfts.length > 0 && (
        <div className="nft-grid">
          {nfts.map((nft) => (
            <article key={nft.id} className="nft-card">
              {nft.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={nft.image_url} alt="" className="nft-image" />
              ) : (
                <div className="nft-image nft-image-empty">🎴</div>
              )}
              <h3>{nft.name}</h3>
              <p className="panel-note">#{nft.token_id} · {STATUS_LABEL[nft.status]}{nft.attach_fee_paid ? ' · fee paid' : ' · penny fee due'}</p>
              <div className="button-row">
                {!nft.listing_id && nft.status !== 'released' && (
                  <button className="btn btn-teal btn-small" onClick={() => listForSwap(nft)} disabled={busy}>List for swap</button>
                )}
                {escrowConfigured() && nft.status === 'wallet_verified' && isConnected && (
                  <button className="btn btn-gold btn-small" onClick={() => holdInEscrow(nft)} disabled={busy}>Hold in escrow</button>
                )}
                {!escrowConfigured() && feeRecipientConfigured() && !nft.attach_fee_paid && isConnected && (
                  <button className="btn btn-ghost btn-small" onClick={() => payAttachFee(nft)} disabled={busy}>Pay penny fee</button>
                )}
                {nft.status === 'wallet_verified' && (
                  <button className="btn btn-ghost btn-small" onClick={() => detach(nft)} disabled={busy}>Detach</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <h3>Attach an NFT</h3>
      <div className="button-row">
        <button className="btn btn-ghost btn-small" onClick={discover} disabled={busy}>Scan my wallet for NFTs</button>
      </div>
      {discoveryNote && <p className="panel-note">{discoveryNote}</p>}
      {discovered.length > 0 && (
        <div className="nft-grid">
          {discovered.map((d) => (
            <article key={`${d.contractAddress}-${d.tokenId}`} className="nft-card">
              {d.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.imageUrl} alt="" className="nft-image" />
              ) : (
                <div className="nft-image nft-image-empty">🎴</div>
              )}
              <h3>{d.name}</h3>
              <p className="panel-note">#{d.tokenId}</p>
              <button className="btn btn-teal btn-small" onClick={() => attach(d.contractAddress, d.tokenId, d.chainId, d.name, d.imageUrl)} disabled={busy}>
                Attach
              </button>
            </article>
          ))}
        </div>
      )}
      <label className="field">
        <span>Chain</span>
        <select value={chainId} onChange={(e) => setChainId(Number(e.target.value))}>
          <option value={8453}>Base</option>
          <option value={84532}>Base Sepolia</option>
          <option value={1}>Ethereum</option>
        </select>
      </label>
      <label className="field">
        <span>NFT contract address</span>
        <input value={contract} onChange={(e) => setContract(e.target.value)} placeholder="0x…" />
      </label>
      <label className="field">
        <span>Token ID</span>
        <input value={tokenId} onChange={(e) => setTokenId(e.target.value)} placeholder="e.g. 42" />
      </label>
      {error && <p className="form-error">{error}</p>}
      {note && <p className="form-ok">{note}</p>}
      <button className="btn btn-gold" onClick={() => attach(contract, tokenId, chainId)} disabled={busy || !contract || !tokenId}>
        {busy ? 'Verifying on-chain…' : 'Verify & attach NFT'}
      </button>
      {!escrowConfigured() && (
        <p className="panel-note">Escrow holding switches on when the BarterEscrow contract is deployed — attached NFTs stay wallet-verified until then.</p>
      )}
    </section>
  );
}
