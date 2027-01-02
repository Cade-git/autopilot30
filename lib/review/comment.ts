export const REVIEW_COMMENT_MAX = 500;

/** True when a review comment is missing, empty, or at most 500 characters. */
export function isReviewComment(value: unknown): boolean {
  if (value == null) return true;
  return typeof value === "string" && value.length <= REVIEW_COMMENT_MAX;
}

/** Keeps a typed comment within the stored limit. */
export function clipReviewComment(value: string): string {
  return value.slice(0, REVIEW_COMMENT_MAX);
}

export interface ReviewSubmission {
  rating: number;
  comment: string;
  canFeature: boolean;
  appDay?: number;
}

/** Parses a review body. Null when the rating or comment is not allowed. */
export function parseReviewSubmission(body: Record<string, unknown>): ReviewSubmission | null {
  const rating = body.rating;
  if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5) return null;
  const raw = body.comment;
  if (raw != null && typeof raw !== "string") return null;
  const comment = typeof raw === "string" ? raw : "";
  if (!isReviewComment(comment)) return null;
  if (body.canFeature != null && typeof body.canFeature !== "boolean") return null;
  const appDay = body.appDay;
  if (appDay != null && (!Number.isInteger(appDay) || (appDay as number) < 1 || (appDay as number) > 10_000)) return null;
  return {
    rating: rating as number,
    comment,
    canFeature: body.canFeature === true,
    appDay: typeof appDay === "number" ? appDay : undefined,
  };
}
