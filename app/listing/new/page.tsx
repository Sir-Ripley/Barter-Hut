import ListingForm from '@/components/ListingForm';

export default async function NewListingPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  return <ListingForm editId={edit} />;
}
