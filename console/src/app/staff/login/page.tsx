"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Password, Select } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { AuthCard } from "@/components/ui";
import { errorMessage } from "@/lib/api";

/** The shop this device last signed in to, preselected. */
const SHOP_KEY = "staffShopId";

export default function StaffLogin() {
  const router = useRouter();
  const [shops, setShops] = useState<ShopDto[]>([]);
  const [shopId, setShopId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch("/api/staff/session").then((res) => res.ok && router.replace("/staff"));
    fetch("/api/shops")
      .then((res) => res.json() as Promise<ShopDto[]>)
      .then((list) => {
        setShops(list);
        const last = localStorage.getItem(SHOP_KEY);
        setShopId(list.find((s) => s.id === last)?.id ?? list[0]?.id ?? "");
      })
      .catch(() => setError("매장 목록을 불러오지 못했습니다. 새로고침해 주세요."));
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shopId, pin }),
      });
      setPin("");
      if (!res.ok) return setError(await errorMessage(res, "로그인하지 못했습니다."));
      localStorage.setItem(SHOP_KEY, shopId);
      router.replace("/staff");
    } catch {
      setError("서버에 연결하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const options = shops.map((s) => ({ value: s.id, label: s.name }));
  return (
    <AuthCard title="직원 로그인" sub="매장을 고르고 매장 PIN을 입력하세요.">
      <form onSubmit={submit} className="grid gap-5">
        <Select
          label="매장"
          size="lg"
          options={options}
          value={shopId}
          onChange={(v: string) => setShopId(v)}
          getOptionValue={(o) => o.value}
          displayValue={(v: string) => options.find((o) => o.value === v)?.label ?? "매장 선택"}
        />
        <Password
          label="PIN"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={12}
          size="lg"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          error={error || undefined}
          required
        />
        <Button type="submit" size="lg" isLoading={busy} disabled={!shopId}>
          로그인
        </Button>
      </form>
    </AuthCard>
  );
}
