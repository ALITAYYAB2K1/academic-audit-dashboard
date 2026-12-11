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
      compliantCount: 3,
      partiallyCompliantCount: 0,
      nonCompliantCount: 0,
      naCount: 0,
      applicableCount: 3,
      totalRated: 3,
    });
  });

  it('weights PARTIALLY_COMPLIANT at 0.5 and excludes NA from denominator', () => {
    // 3 Compliant + 1 Partial (0.5) + 1 Non-Compliant + 1 NA => 3.5 / 5 = 70%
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
      compliantCount: 3,
      partiallyCompliantCount: 1,
      nonCompliantCount: 1,
      naCount: 1,
      applicableCount: 5,
      totalRated: 6,
    });
  });

  it('returns 0% (never NaN or Infinity) when all ratings are NA', () => {
    const result = calculateCompliance([RatingValue.NA, RatingValue.NA]);
    expect(result.compliancePercent).toBe(0);
    expect(Number.isNaN(result.compliancePercent)).toBe(false);
    expect(result.applicableCount).toBe(0);
    expect(result.naCount).toBe(2);
    expect(result.totalRated).toBe(2);
  });

  it('returns 0% for an empty ratings array', () => {
    const result = calculateCompliance([]);
    expect(result).toEqual({
      compliancePercent: 0,
      compliantCount: 0,
      partiallyCompliantCount: 0,
      nonCompliantCount: 0,
      naCount: 0,
      applicableCount: 0,
      totalRated: 0,
    });
  });

  it('rounds compliancePercent to 2 decimal places', () => {
    // 1 Compliant + 1 Partial + 1 Non-Compliant = 1.5 / 3 = 50%
    // 2 Compliant + 1 Non-Compliant = 2 / 3 = 66.6666... => 66.67%
    const result = calculateCompliance([
      RatingValue.COMPLIANT,
      RatingValue.COMPLIANT,
      RatingValue.NON_COMPLIANT,
    ]);
    expect(result.compliancePercent).toBe(66.67);
  });
});
