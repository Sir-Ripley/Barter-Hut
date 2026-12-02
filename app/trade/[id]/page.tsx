import TradeRoom from '@/components/TradeRoom';

export default async function TradePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TradeRoom tradeId={id} />;
}
