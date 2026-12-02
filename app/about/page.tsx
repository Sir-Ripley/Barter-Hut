import Link from 'next/link';

export default function AboutPage() {
  return (
    <div className="panel narrow">
      <h1>How the Barter-Hut works</h1>
      <p>
        The Digital Barter-Hut is a free swapping service — a digital campfire where people trade creative
        skills and services without needing a pile of cash. Someone needs a groovy logo for a lucid-dreaming
        blog; someone else writes far-out poetry and needs trippy background music. The Hut introduces them.
      </p>
      <h2>The trade flow</h2>
      <p>
        Post an <strong>offer</strong> or a <strong>need</strong>. The Hut Catalyst suggests collaborations
        based on complementary kinds, shared tags, craft affinity, and trade terms. When a proposal lands,
        accept it to open a trade room: agree the details in messages, make the swap (or settle a fee in
        USDC on Base), then both traders confirm completion and review each other. Reputation is earned,
        never bought.
      </p>
      <h2>Fees, escrow, and wallets</h2>
      <p>
        Barter is always free. When a trade carries a fee, it settles in USDC on Base from your own wallet —
        Coinbase Smart Wallet (passkey), Coinbase Wallet, or any injected wallet. The BarterEscrow contract
        holds fee payments until the buyer confirms the swap arrived; until it is deployed, fees settle as
        direct transfers recorded against the trade, and the payment panel says so plainly. The Hut never
        holds your keys and never signs for you.
      </p>
      <h2>The AI studio</h2>
      <p>
        No skill to swap yet? Co-create one: Gemini helps craft poems, lyrics, brand briefs, and story seeds
        you can offer at the fire. AI-crafted listings are tagged honestly so traders know what they are
        trading for.
      </p>
      <h2>Keeping the fire safe</h2>
      <p>
        Agree terms in the trade room before anything ships or pays. Start small with new traders, check
        reviews, and use the report button when something smells off. Never send a seed phrase to anyone —
        the Hut will never ask.
      </p>
      <div className="button-row">
        <Link href="/listing/new" className="btn btn-gold">Post a swap</Link>
        <Link href="/explore" className="btn btn-teal">Explore swaps</Link>
      </div>
    </div>
  );
}
