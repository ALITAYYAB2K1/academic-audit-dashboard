import { RatingValue } from '../generated/prisma/client';

export interface ComplianceStats {
  compliancePercent: number;
  compliantCount: number;
  partiallyCompliantCount: number;
  nonCompliantCount: number;
  naCount: number;
  applicableCount: number;
  totalRated: number;
}

export function calculateCompliance(ratings: RatingValue[]): ComplianceStats {
  let compliantCount = 0;
  let partiallyCompliantCount = 0;
  let nonCompliantCount = 0;
  let naCount = 0;

  for (const r of ratings) {
    switch (r) {
      case RatingValue.COMPLIANT:
        compliantCount++;
        break;
      case RatingValue.PARTIALLY_COMPLIANT:
        partiallyCompliantCount++;
        break;
      case RatingValue.NON_COMPLIANT:
        nonCompliantCount++;
        break;
      case RatingValue.NA:
        naCount++;
        break;
    }
  }

  const totalRated = ratings.length;
  const applicableCount = totalRated - naCount;

  if (applicableCount === 0) {
    return {
      compliancePercent: 0,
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

  return {
    compliancePercent,
    compliantCount,
    partiallyCompliantCount,
    nonCompliantCount,
    naCount,
    applicableCount,
    totalRated,
  };
}
