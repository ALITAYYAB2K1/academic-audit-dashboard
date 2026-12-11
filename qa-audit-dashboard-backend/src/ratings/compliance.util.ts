import { RatingValue } from '../generated/prisma/client';

export interface WeightedRatingInput {
  rating: RatingValue;
  weight?: number;
}

export interface ComplianceStats {
  compliancePercent: number;
  weightedCompliancePercent: number;
  compliantCount: number;
  partiallyCompliantCount: number;
  nonCompliantCount: number;
  naCount: number;
  applicableCount: number;
  totalRated: number;
}

export function calculateCompliance(
  ratings: Array<RatingValue | WeightedRatingInput>,
): ComplianceStats {
  let compliantCount = 0;
  let partiallyCompliantCount = 0;
  let nonCompliantCount = 0;
  let naCount = 0;

  let weightedScoreSum = 0;
  let applicableWeightSum = 0;

  for (const item of ratings) {
    const r = typeof item === 'string' ? item : item.rating;
    const rawWeight = typeof item === 'string' ? 1 : (item.weight ?? 1);
    const weight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1;

    switch (r) {
      case RatingValue.COMPLIANT:
        compliantCount++;
        weightedScoreSum += 1 * weight;
        applicableWeightSum += weight;
        break;
      case RatingValue.PARTIALLY_COMPLIANT:
        partiallyCompliantCount++;
        weightedScoreSum += 0.5 * weight;
        applicableWeightSum += weight;
        break;
      case RatingValue.NON_COMPLIANT:
        nonCompliantCount++;
        applicableWeightSum += weight;
        break;
      case RatingValue.NA:
        naCount++;
        break;
    }
  }

  const totalRated = ratings.length;
  const applicableCount = totalRated - naCount;

  if (applicableCount === 0 || applicableWeightSum === 0) {
    return {
      compliancePercent: 0,
      weightedCompliancePercent: 0,
      compliantCount,
      partiallyCompliantCount,
      nonCompliantCount,
      naCount,
      applicableCount: 0,
      totalRated,
    };
  }

  const rawPercent =
    ((compliantCount + 0.5 * partiallyCompliantCount) / applicableCount) * 100;
  const compliancePercent = Math.round(rawPercent * 100) / 100;

  const rawWeighted = (weightedScoreSum / applicableWeightSum) * 100;
  const weightedCompliancePercent = Math.round(rawWeighted * 100) / 100;

  return {
    compliancePercent,
    weightedCompliancePercent,
    compliantCount,
    partiallyCompliantCount,
    nonCompliantCount,
    naCount,
    applicableCount,
    totalRated,
  };
}
