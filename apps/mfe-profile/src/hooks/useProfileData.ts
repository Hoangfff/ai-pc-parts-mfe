"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AUTH_UPDATED_EVENT,
  fetchAuthMe,
  fetchProfile,
  type AuthSessionSnapshot,
  type PurchaseOrder,
  type UserProfileData,
} from "@repo/core-shared";

const EMPTY_PROFILE: UserProfileData = {
  name: "Guest Account",
  email: "",
  phone: "",
  avatarInitials: "GS",
  memberSince: String(new Date().getFullYear()),
  payment: {
    brand: "",
    last4: "",
    expiry: "",
    billingZip: "",
  },
};

export function useProfileData() {
  const [profile, setProfile] = useState<UserProfileData>(EMPTY_PROFILE);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [auth, setAuth] = useState<AuthSessionSnapshot>({
    authenticated: false,
    user: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [snapshot, session] = await Promise.all([fetchProfile(), fetchAuthMe()]);
      setProfile(snapshot.profile);
      setOrders(snapshot.orders);
      setAuth(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch profile");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const onAuthUpdated = () => {
      void reload();
    };
    window.addEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    return () => window.removeEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
  }, [reload]);

  return { profile, orders, auth, isLoading, error, reload };
}
