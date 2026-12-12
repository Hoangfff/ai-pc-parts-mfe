import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "accent" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  pill?: boolean;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<NonNullable<ButtonProps["variant"]>, React.CSSProperties> = {
  primary: {
    backgroundColor: "var(--color-primary)",
    color: "var(--text-primary)",
    border: "1px solid var(--color-primary-hover)",
  },
  accent: {
    backgroundColor: "var(--color-accent)",
    color: "var(--color-accent-text)",
    border: "1px solid var(--color-accent)",
    fontWeight: 700,
  },
  outline: {
    backgroundColor: "transparent",
    color: "var(--text-primary)",
    border: "1px solid var(--border-strong)",
  },
  ghost: {
    backgroundColor: "transparent",
    color: "var(--text-secondary)",
    border: "1px solid transparent",
  },
};

const SIZE_STYLES: Record<NonNullable<ButtonProps["size"]>, React.CSSProperties> = {
  sm: { padding: "0.35rem 0.75rem", fontSize: "0.75rem" },
  md: { padding: "0.5rem 1rem", fontSize: "0.875rem" },
  lg: { padding: "0.65rem 1.35rem", fontSize: "0.95rem" },
};

export function Button({
  variant = "primary",
  size = "md",
  pill = false,
  fullWidth = false,
  style,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.4rem",
        borderRadius: pill ? "var(--radius-pill)" : "var(--radius-sm)",
        cursor: props.disabled ? "not-allowed" : "pointer",
        fontWeight: 600,
        transition: "filter 0.15s ease, transform 0.1s ease, background-color 0.15s ease",
        width: fullWidth ? "100%" : undefined,
        opacity: props.disabled ? 0.55 : 1,
        ...VARIANT_STYLES[variant],
        ...SIZE_STYLES[size],
        ...style,
      }}
    >
      {children}
    </button>
  );
}
