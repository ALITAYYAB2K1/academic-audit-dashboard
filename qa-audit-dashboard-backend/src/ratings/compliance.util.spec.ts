import { RatingValue } from '../generated/prisma/client';
import { calculateCompliance } from './compliance.util';

describe('calculateCompliance', () => {
  it('returns 100% when all ratings are COMPLIANT', () => {
    const result = calculateCompliance([
      RatingValue.COMPLIANT,
      RatingValue.COMPLIANT,
      RatingValue.COMPLIANT,
    ]);
    expect(result).toEqual({
      compliancePercent: 100,
      weightedCompliancePercent: 100,
      compliantCount: 3,
      partiallyCompliantCount: 0,
      nonCompliantCount: 0,
      naCount: 0,
      applicableCount: 3,
      totalRated: 3,
    });
  });

  it('weights PARTIALLY_COMPLIANT at 0.5 and excludes NA from denominator', () => {
    const result = calculateCompliance([
      RatingValue.COMPLIANT,
      RatingValue.PARTIALLY_COMPLIANT,
      RatingValue.COMPLIANT,
      RatingValue.NON_COMPLIANT,
      RatingValue.COMPLIANT,
      RatingValue.NA,
    ]);
    expect(result).toEqual({
      compliancePercent: 70,
      weightedCompliancePercent: 70,
      compliantCount: 3,
      partiallyCompliantCount: 1,
      nonCompliantCount: 1,
      naCount: 1,
      applicableCount: 5,
      totalRated: 6,
    });
  });

  it('computes weightedCompliancePercent accurately with criterion weights (1..3)', () => {
    // Unweighted: (1 + 0) / 2 = 50%
    // Weighted: (1*3 + 0*1) / (3 + 1) = 3 / 4 = 75%
    const result = calculateCompliance([
      { rating: RatingValue.COMPLIANT, weight: 3 },
      { rating: RatingValue.NON_COMPLIANT, weight: 1 },
      { rating: RatingValue.NA, weight: 3 },
    ]);
    expect(result.compliancePercent).toBe(50);
    expect(result.weightedCompliancePercent).toBe(75);
    expect(result.applicableCount).toBe(2);
  });

  it('returns 0% (never NaN or Infinity) when all ratings are NA', () => {
    const result = calculateCompliance([RatingValue.NA, RatingValue.NA]);
    expect(result.compliancePercent).toBe(0);
    expect(result.weightedCompliancePercent).toBe(0);
    expect(Number.isNaN(result.compliancePercent)).toBe(false);
    expect(result.applicableCount).toBe(0);
    expect(result.naCount).toBe(2);
    expect(result.totalRated).toBe(2);
  });

  it('returns 0% for an empty ratings array', () => {
    const result = calculateCompliance([]);
    expect(result).toEqual({
      compliancePercent: 0,
      weightedCompliancePercent: 0,
      compliantCount: 0,
      partiallyCompliantCount: 0,
      nonCompliantCount: 0,
      naCount: 0,
      applicableCount: 0,
      totalRated: 0,
    });
  });

  it('rounds compliancePercent to 2 decimal places', () => {
    const result = calculateCompliance([
      RatingValue.COMPLIANT,
      RatingValue.COMPLIANT,
      RatingValue.NON_COMPLIANT,
    ]);
    expect(result.compliancePercent).toBe(66.67);
    expect(result.weightedCompliancePercent).toBe(66.67);
  });
});
