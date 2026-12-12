import React from "react";

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export function ToggleSwitch({ checked, onChange, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "54px",
        height: "24px",
        padding: "2px 4px",
        borderRadius: "var(--radius-pill)",
        border: `1px solid ${checked ? "var(--color-accent)" : "var(--border-strong)"}`,
        backgroundColor: checked ? "var(--color-primary)" : "var(--bg-elevated)",
        color: checked ? "var(--color-accent)" : "var(--text-muted)",
        fontSize: "0.625rem",
        fontWeight: 700,
        cursor: "pointer",
        position: "relative",
        transition: "all 0.18s ease",
      }}
    >
      <span
        style={{
          width: "16px",
          height: "16px",
          borderRadius: "50%",
          backgroundColor: checked ? "var(--color-accent)" : "var(--text-secondary)",
          transform: checked ? "translateX(28px)" : "translateX(0)",
          transition: "transform 0.18s ease",
        }}
      />
      <span
        style={{
          position: "absolute",
          left: checked ? "7px" : undefined,
          right: checked ? undefined : "7px",
          pointerEvents: "none",
        }}
      >
        {checked ? "ON" : "OFF"}
      </span>
    </button>
  );
}
