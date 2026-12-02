import { currentProfile } from '@/lib/auth';
import { json } from '@/lib/api';

export async function GET(req: Request) {
  const profile = await currentProfile(req).catch(() => null);
  return json({ profile });
}
