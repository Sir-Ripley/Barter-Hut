'use client';

import { useState } from 'react';
import { useAccount, useWriteContract, useSwitchChain } from 'wagmi';
import { keccak256, toBytes } from 'viem';
import { apiJson } from '@/lib/client';
import { PAYMENT_CHAIN, USDC, explorerTxUrl } from '@/lib/chains';
import { ERC20_ABI, ESCROW_ABI, ESCROW_ADDRESS, escrowConfigured, usdToUsdcUnits } from '@/lib/escrow';
import { PLATFORM_FEE_ADDRESS, feeRecipientConfigured, splitFee } from '@/lib/fees';
import type { Payment, Profile, Trade } from '@/lib/types';

/** Fee settlement for a trade.
 *  - Escrow deployed: buyer approves + deposits USDC into BarterEscrow;
 *    release happens when the buyer confirms the swap is done.
 *  - No escrow yet: direct USDC transfer to the seller's linked wallet,
 *    recorded against the trade; seller confirms receipt.
 *  Either way the trader signs in their own wallet. */
export default function PaymentPanel({
  trade,
  me,
  other,
  payments,
  onChange,
}: {
  trade: Trade;
  me: Profile;
  other: Profile | null;
  payments: Payment[];
  onChange: () => void;
}) {
  const { address, isConnected, chainId } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const { switchChainAsync } = useSwitchChain();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const usdc = USDC[PAYMENT_CHAIN.id];

  async function ensureBase() {
    if (chainId !== PAYMENT_CHAIN.id) await switchChainAsync({ chainId: PAYMENT_CHAIN.id });
  }

  async function payDirect() {
    if (!other?.wallet_address) {
      setError('The other trader has not linked a wallet yet — ask them to link one from the header.');
      return;
    }
    const usd = Number(amount);
    if (!usd || usd <= 0) return setError('Enter an amount');
    setBusy(true);
    setError('');
    try {
      await ensureBase();
      const { sellerUsd, feeUsd } = splitFee(usd);
      const hash = await writeContractAsync({
        address: usdc,
        abi: ERC20_ABI,
        functionName: 'transfer',
        args: [other.wallet_address as `0x${string}`, usdToUsdcUnits(feeRecipientConfigured() ? sellerUsd : usd)],
      });
      let feeTxHash: string | undefined;
      if (feeRecipientConfigured() && feeUsd > 0) {
        feeTxHash = await writeContractAsync({
          address: usdc,
          abi: ERC20_ABI,
          functionName: 'transfer',
          args: [PLATFORM_FEE_ADDRESS as `0x${string}`, usdToUsdcUnits(feeUsd)],
        });
      }
      await apiJson('/api/payments', {
        method: 'POST',
        body: JSON.stringify({ trade_id: trade.id, amount_usd: usd, method: 'usdc_direct', tx_hash: hash, fee_tx_hash: feeTxHash }),
      });
      setNote(
        feeTxHash
          ? `Paid: $${sellerUsd} to the trader, $${feeUsd} Hut fee (1%). They confirm receipt below.`
          : 'Payment sent — the other trader confirms receipt below. The 1% Hut fee is recorded as due until a fee wallet is configured.',
      );
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message.slice(0, 300) : 'Payment failed');
    } finally {
      setBusy(false);
    }
  }

  async function payEscrow() {
    if (!other?.wallet_address) {
      setError('The other trader has not linked a wallet yet — ask them to link one from the header.');
      return;
    }
    const usd = Number(amount);
    if (!usd || usd <= 0) return setError('Enter an amount');
    setBusy(true);
    setError('');
    try {
      await ensureBase();
      const units = usdToUsdcUnits(usd);
      await writeContractAsync({ address: usdc, abi: ERC20_ABI, functionName: 'approve', args: [ESCROW_ADDRESS as `0x${string}`, units] });
      const hash = await writeContractAsync({
        address: ESCROW_ADDRESS as `0x${string}`,
        abi: ESCROW_ABI,
        functionName: 'createEscrow',
        args: [keccak256(toBytes(trade.id)), other.wallet_address as `0x${string}`, units],
      });
      await apiJson('/api/payments', {
        method: 'POST',
        body: JSON.stringify({ trade_id: trade.id, amount_usd: usd, method: 'usdc_escrow', tx_hash: hash }),
      });
      setNote('USDC is held in escrow. Release it from your wallet once the swap arrives.');
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message.slice(0, 300) : 'Escrow deposit failed');
    } finally {
      setBusy(false);
    }
  }

  async function confirmReceipt(payment: Payment) {
    setBusy(true);
    try {
      await apiJson('/api/payments', { method: 'PATCH', body: JSON.stringify({ id: payment.id, status: 'confirmed' }) });
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <h3>Fee payment (USDC on Base)</h3>
      <p className="panel-note">
        {escrowConfigured()
          ? 'Escrow is live: USDC is held by the BarterEscrow contract until the buyer confirms the swap. On release the trader receives 99% and the Hut 1%.'
          : 'Escrow contract is not deployed yet, so fees settle as direct USDC transfers recorded against this trade. Only pay people you have agreed terms with in this room.'}
      </p>
      <p className="panel-note">Hut fee: 1% on settled crypto fee trades. Barter-only swaps are always free.</p>
      {!isConnected ? (
        <p>Connect your wallet (top right) to pay or receive fees.</p>
      ) : (
        <>
          <label className="field">
            <span>Amount (USD)</span>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 25" />
          </label>
          {Number(amount) > 0 && (
            <p className="panel-note fee-breakdown">
              Trader receives ${splitFee(Number(amount)).sellerUsd} · Hut fee (1%) ${splitFee(Number(amount)).feeUsd}
            </p>
          )}
          <div className="button-row">
            {escrowConfigured() ? (
              <button className="btn btn-gold" onClick={payEscrow} disabled={busy}>{busy ? 'Working…' : 'Deposit into escrow'}</button>
            ) : (
              <button className="btn btn-gold" onClick={payDirect} disabled={busy}>{busy ? 'Working…' : `Pay ${other ? `@${other.handle}` : 'trader'} in USDC`}</button>
            )}
          </div>
          {address && <p className="panel-note">Paying from {address.slice(0, 6)}…{address.slice(-4)}</p>}
          {other?.basename_verified && other.basename && (
            <p className="panel-note">Payee identity: ✓ {other.basename} → {other.wallet_address?.slice(0, 6)}…{other.wallet_address?.slice(-4)} (verified on Base)</p>
          )}
        </>
      )}
      {error && <p className="form-error">{error}</p>}
      {note && <p className="form-ok">{note}</p>}
      {payments.length > 0 && (
        <ul className="payment-list">
          {payments.map((p) => (
            <li key={p.id}>
              <span>${p.amount_usd} · {p.method === 'usdc_escrow' ? 'Escrow' : 'Direct'} · {p.status} · Hut fee ${p.platform_fee_usd} ({p.fee_status})</span>
              {p.tx_hash && (
                <a href={explorerTxUrl(PAYMENT_CHAIN.id, p.tx_hash)} target="_blank" rel="noreferrer">tx</a>
              )}
              {p.payee_id === me.id && p.status === 'sent' && (
                <button className="btn btn-teal btn-small" onClick={() => confirmReceipt(p)} disabled={busy}>Confirm receipt</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
