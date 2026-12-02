export type ListingKind = 'offer' | 'need';
export type TradeMode = 'barter' | 'fee' | 'either';

export interface Profile {
  id: string;
  auth_user_id: string | null;
  wallet_address: string | null;
  handle: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  location: string;
  skills: string[];
  wants: string[];
  reputation: number;
  trades_completed: number;
  ai_creations_used: number;
  is_admin: boolean;
  created_at: string;
}

export interface Listing {
  id: string;
  owner_id: string;
  kind: ListingKind;
  title: string;
  description: string;
  category: string;
  tags: string[];
  image_url: string | null;
  trade_mode: TradeMode;
  fee_usd: number | null;
  location: string;
  remote: boolean;
  status: 'active' | 'paused' | 'closed';
  featured: boolean;
  is_example: boolean;
  created_at: string;
  updated_at: string;
  owner?: Pick<Profile, 'id' | 'handle' | 'display_name' | 'avatar_url' | 'reputation' | 'trades_completed'>;
}

export interface Proposal {
  id: string;
  listing_id: string;
  from_profile: string;
  to_profile: string;
  give_kind: 'listing' | 'service' | 'fee';
  give_listing_id: string | null;
  give_description: string;
  fee_usd: number | null;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'countered' | 'withdrawn';
  created_at: string;
}

export interface Trade {
  id: string;
  proposal_id: string;
  listing_id: string;
  party_a: string;
  party_b: string;
  status: 'active' | 'a_confirmed' | 'b_confirmed' | 'completed' | 'cancelled' | 'disputed';
  created_at: string;
  completed_at: string | null;
}

export interface TradeMessage {
  id: string;
  trade_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export interface Payment {
  id: string;
  trade_id: string | null;
  payer_id: string;
  payee_id: string;
  amount_usd: number;
  method: 'usdc_direct' | 'usdc_escrow';
  tx_hash: string | null;
  escrow_id: string | null;
  status: 'intent' | 'sent' | 'confirmed' | 'released' | 'refunded';
  created_at: string;
}

export const CATEGORIES = [
  'Art & Design',
  'Music & Audio',
  'Writing & Poetry',
  'Tech & Code',
  'Crafts & Handmade',
  'Food & Home',
  'Wellness & Readings',
  'Teaching & Coaching',
  'Photo & Video',
  'Odd Jobs & Help',
  'Digital Goods',
  'Other',
] as const;
