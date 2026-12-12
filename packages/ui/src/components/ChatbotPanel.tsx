"use client";

import React, { useState } from "react";
import styles from "./ChatbotPanel.module.css";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export interface ChatbotPanelProps {
  onClose: () => void;
  activeContext?: string;
  quickPrompts?: string[];
}

const DEFAULT_PROMPTS = ["Filter results", "Compare products", "Best value", "Build a 1440p PC"];

const INITIAL_MESSAGES: Message[] = [
  {
    id: "m1",
    role: "assistant",
    text: "Hey! Celeste here. Ask me to compare parts, check socket compatibility, or plan your next PC build.",
  },
];

export function ChatbotPanel({
  onClose,
  activeContext,
  quickPrompts = DEFAULT_PROMPTS,
}: ChatbotPanelProps) {
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState("");

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const userMsg: Message = { id: `u-${Date.now()}`, role: "user", text: trimmed };
    const botMsg: Message = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      text: activeContext
        ? `For "${activeContext.slice(0, 48)}...", I recommend pairing it with a DDR5-6000+ kit and a 240mm+ AIO cooler.`
        : `Got it! Looking into "${trimmed}". The Ryzen 7 9800X3D leads in 1440p gaming, while Core Ultra 9 285K excels in multi-core productivity.`,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput("");
  };

  return (
    <aside className={styles.panel} aria-label="Ask Celeste AI Assistant">
      <div className={styles.panelHeader}>
        <div className={styles.headerTitle}>
          <span className={styles.sparkle}>✦</span>
          <span>Ask Celeste</span>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={() => setMessages(INITIAL_MESSAGES)}
            title="New chat"
          >
            ✎
          </button>
          <button type="button" className={styles.headerBtn} onClick={onClose} title="Close">
            ✕
          </button>
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.promoCard}>
          <div className={styles.promoTitle}>
            Build a 1440p gaming PC under $1,500 or compare LGA 1851 vs AM5 CPUs.
          </div>
          <div className={styles.chipRow}>
            {quickPrompts.map((label) => (
              <button
                key={label}
                type="button"
                className={styles.chip}
                onClick={() => sendMessage(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {messages.map((msg) => (
          <div key={msg.id} className={msg.role === "user" ? styles.msgUser : styles.msgBot}>
            {msg.text}
          </div>
        ))}
      </div>

      <div className={styles.footer}>
        <div className={styles.inputBox}>
          <textarea
            className={styles.textarea}
            placeholder="Tell me what you are looking to find or build today..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
          />
          <button
            type="button"
            className={styles.sendBtn}
            onClick={() => sendMessage(input)}
            aria-label="Send message"
          >
            →
          </button>
        </div>
        <div className={styles.disclaimer}>
          You&apos;re using CoreForge AI Mode (Celeste), which can make mistakes.
        </div>
      </div>
    </aside>
  );
}
