import { generateRecommendations, type RecommendResponse } from '@/lib/comboEngine';
import { getStatusSnapshot } from '@/lib/scheduler';
import { ComboWorkbench } from '@/components/ComboWorkbench';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialStatus = await getStatusSnapshot();

  let initialRecommendation: RecommendResponse | null = null;
  if (
    initialStatus.totalSkins > 0 &&
    initialStatus.pricedVariants > 0 &&
    initialStatus.analyzedColorCount > 0 &&
    initialStatus.usdTryRate
  ) {
    try {
      initialRecommendation = await generateRecommendations({
        selectedColors: ['sector-11-ring-5'],
        harmonyMode: 'complementary',
        budgetTRY: 30_000,
        budgetStrategy: 'balanced',
        allowNeutralAccents: true,
        minWearPreference: 'any',
      });
    } catch {
      initialRecommendation = null;
    }
  }

  return (
    <ComboWorkbench
      initialStatus={initialStatus}
      initialRecommendation={initialRecommendation}
    />
  );
}
