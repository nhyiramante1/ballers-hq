import { describe, expect, it } from 'vitest';
import { RatingProgress, ratingProgressCopy } from './rating-progress';

describe('private rating progress', () => {
  it('hides absent/closed counts and keeps zero visible', () => {
    expect(RatingProgress({ count: null })).toBeNull();
    expect(RatingProgress({ count: undefined })).toBeNull();
    expect(RatingProgress({ count: 0 })).not.toBeNull();
  });
  it('handles singular, plural and the minimum-rater threshold', () => {
    expect(ratingProgressCopy(1)).toEqual({ count: '1 teammate has rated you so far', needed: '2 more needed for your rating to count' });
    expect(ratingProgressCopy(2)).toEqual({ count: '2 teammates have rated you so far', needed: '1 more needed for your rating to count' });
    expect(ratingProgressCopy(3)).toEqual({ count: '3 teammates have rated you so far', needed: null });
  });
});
