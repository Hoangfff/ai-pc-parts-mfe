"use client";

import { useEffect, useState } from "react";
import {
  INITIAL_PROFILE_SEED,
  fetchProfile,
  type PurchaseOrder,
  type UserProfileData,
} from "@repo/core-shared";

export function useProfileData() {
  const [profile, setProfile] = useState<UserProfileData>(INITIAL_PROFILE_SEED);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchProfile()
      .then((snapshot) => {
        if (!cancelled) {
          setProfile(snapshot.profile);
          setOrders(snapshot.orders);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to fetch profile");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { profile, orders, isLoading, error };
}
