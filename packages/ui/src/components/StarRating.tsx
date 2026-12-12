import React from "react";

export interface StarRatingProps {
  rating: number;
  count?: number;
}

export function StarRating({ rating, count }: StarRatingProps) {
  const fullStars = Math.round(rating);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.25rem",
        fontSize: "0.8rem",
      }}
      aria-label={`${rating} out of 5 stars`}
    >
      <span style={{ color: "var(--color-accent)", letterSpacing: "1px" }}>
        {"★".repeat(fullStars)}
        <span style={{ color: "var(--border-strong)" }}>{"★".repeat(5 - fullStars)}</span>
      </span>
      {typeof count === "number" && (
        <span style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>({count})</span>
      )}
    </span>
  );
}
