"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  emitProductHoverEnter,
  emitProductHoverLeave,
  type HoverProductPayload,
} from "@repo/ai-service-facade";
import {
  fetchProducts,
  type CatalogProduct,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
} from "@repo/core-shared";
import { Badge, Button } from "@repo/ui";
import styles from "./BuilderShell.module.css";

const SLOT_TO_CATEGORY: Record<PcBuildSlotKey, { categoryId: string; title: string }> = {
  cpu: { categoryId: "cpus", title: "CPU / Processor" },
  motherboard: { categoryId: "motherboards", title: "Motherboard" },
  gpu: { categoryId: "gpus", title: "Graphics Card (GPU)" },
  ram: { categoryId: "memory", title: "Memory (RAM)" },
  storage: { categoryId: "storage", title: "Storage & SSD" },
  psu: { categoryId: "power-supplies", title: "Power Supply (PSU)" },
  cooler: { categoryId: "cooling", title: "CPU Cooler" },
  case: { categoryId: "cases", title: "PC Case / Chassis" },
};

interface PartPickerModalProps {
  slot: PcBuildSlotKey;
  currentItem?: PcBuildSlotItem;
  onSelect: (productId: string) => void;
  onClear?: () => void;
  onClose: () => void;
}

export function PartPickerModal({
  slot,
  currentItem,
  onSelect,
  onClear,
  onClose,
}: PartPickerModalProps) {
  const meta = SLOT_TO_CATEGORY[slot];
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      fetchProducts({
        category: meta.categoryId,
        q: query.trim() || undefined,
        limit: 24,
      })
        .then((list) => {
          if (!cancelled) setProducts(list);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Failed to load parts");
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [meta.categoryId, query]);

  const hoverPayloads = useMemo<HoverProductPayload[]>(
    () =>
      products.map((item) => ({
        id: item.id,
        title: item.title,
        brand: item.brand,
        categoryId: item.categoryId,
        price: item.price,
        socket: item.socket,
        specs: item.specs.slice(0, 4),
        specsDetail: item.specsDetail,
        visibleOnScreen: [item.brand, item.specsDetail?.socket ?? "", `$${item.price.toFixed(2)}`].filter(Boolean),
      })),
    [products]
  );

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label={`Pick ${meta.title}`}>
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <div>
            <h2 className={styles.panelTitle}>Chọn linh kiện: {meta.title}</h2>
            <span className={styles.mutedSub}>Dữ liệu kéo trực tiếp từ External Hardware APIs</span>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            ✕ Đóng
          </Button>
        </div>

        {currentItem && onClear && (
          <div className={styles.currentPartBar}>
            <div className={styles.currentPartText}>
              <span className={styles.currentPartLabel}>Đang lắp trong khe này</span>
              <span className={styles.currentPartName}>
                {currentItem.title} — ${currentItem.price.toFixed(2)}
              </span>
            </div>
            <button
              type="button"
              className={styles.modalRemoveBtn}
              onClick={onClear}
            >
              ✕ Gỡ linh kiện khỏi khe này
            </button>
          </div>
        )}

        <input
          type="text"
          className={styles.searchInput}
          placeholder={`Tìm ${meta.title} theo tên, hãng, socket (VD: AM5, RTX, DDR5, 850W)...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />

        <div className={styles.modalList}>
          {isLoading ? (
            <div className={styles.emptyMsg}>Đang tải danh sách linh kiện từ nguồn ngoài...</div>
          ) : error ? (
            <div className={styles.errorBox}>{error}</div>
          ) : products.length === 0 ? (
            <div className={styles.emptyMsg}>Không tìm thấy linh kiện phù hợp.</div>
          ) : (
            products.map((item, idx) => {
              const windowStart = Math.max(0, idx - 2);
              const batchSiblings = hoverPayloads.slice(windowStart, windowStart + 8);
              return (
              <div
                key={item.id}
                className={styles.pickerRow}
                onMouseEnter={() => emitProductHoverEnter(hoverPayloads[idx], batchSiblings)}
                onMouseLeave={() => emitProductHoverLeave(item.id)}
              >
                <div className={styles.pickerInfo}>
                  <div className={styles.pickerTitle}>{item.title}</div>
                  <div className={styles.pickerMeta}>
                    <Badge variant="neutral">{item.brand}</Badge>
                    {item.specsDetail?.socket && <Badge variant="accent">{item.specsDetail.socket}</Badge>}
                    {item.specsDetail?.ramType && <Badge variant="primary">{item.specsDetail.ramType}</Badge>}
                    {item.specsDetail?.psuWattage && <Badge variant="accent">{item.specsDetail.psuWattage}W</Badge>}
                    {item.specsDetail?.tdpWatts && <span>{item.specsDetail.tdpWatts}W TDP</span>}
                    {item.source && <span>• {item.source}</span>}
                  </div>
                </div>
                <div className={styles.pickerRight}>
                  <span className={styles.priceVal}>${item.price.toFixed(2)}</span>
                  <Button variant="accent" size="sm" pill onClick={() => onSelect(item.id)}>
                    Chọn ▸
                  </Button>
                </div>
              </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
