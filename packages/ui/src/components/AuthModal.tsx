"use client";

import React, { useState } from "react";
import { loginApi, registerApi, type AuthSessionSnapshot } from "@repo/core-shared";
import { Button } from "./Button";
import styles from "./AuthModal.module.css";

export interface AuthModalProps {
  isOpen: boolean;
  initialMode?: "login" | "register";
  reasonMessage?: string;
  onClose: () => void;
  onSuccess?: (session: AuthSessionSnapshot) => void;
}

export function AuthModal({
  isOpen,
  initialMode = "login",
  reasonMessage,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res =
        mode === "register"
          ? await registerApi({ name, email, password })
          : await loginApi({ email, password });

      onSuccess?.({ authenticated: res.authenticated, user: res.user });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xác thực thất bại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={mode === "register" ? "Đăng ký tài khoản CoreForge" : "Đăng nhập CoreForge"}
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div>
            <div className={styles.eyebrow}>✦ CoreForge Account</div>
            <h2 className={styles.title}>
              {mode === "register" ? "Tạo tài khoản mới" : "Đăng nhập tài khoản"}
            </h2>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        {reasonMessage && <div className={styles.reasonBox}>{reasonMessage}</div>}

        <div className={styles.preserveNote}>
          ✓ Toàn bộ <strong>giỏ hàng, cấu hình PC Builder và lịch sử chat</strong> bạn đang thao
          tác ở chế độ Khách sẽ được <strong>giữ nguyên 100%</strong> sau khi đăng nhập.
        </div>

        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`${styles.tab} ${mode === "login" ? styles.tabActive : ""}`}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`${styles.tab} ${mode === "register" ? styles.tabActive : ""}`}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Đăng ký mới
          </button>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          {mode === "register" && (
            <label className={styles.field}>
              <span>Họ và tên</span>
              <input
                type="text"
                className={styles.input}
                placeholder="VD: Nguyễn Văn A"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                autoFocus
              />
            </label>
          )}

          <label className={styles.field}>
            <span>Email</span>
            <input
              type="email"
              className={styles.input}
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus={mode === "login"}
            />
          </label>

          <label className={styles.field}>
            <span>Mật khẩu</span>
            <input
              type="password"
              className={styles.input}
              placeholder="Tối thiểu 6 ký tự"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </label>

          {error && <div className={styles.errorBox}>⚠ {error}</div>}

          <div className={styles.actions}>
            <Button type="submit" variant="accent" size="lg" pill fullWidth disabled={busy}>
              {busy
                ? "Đang xử lý..."
                : mode === "register"
                  ? "Đăng ký & Tiếp tục ▸"
                  : "Đăng nhập & Tiếp tục ▸"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
