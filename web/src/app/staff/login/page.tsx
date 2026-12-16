"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Password, Select } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { BoardArt } from "@/components/staff/art";
import AuthWrapperOne, { Marked } from "@/components/ui/auth-wrapper";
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
      const res = await fetch("/api/staff/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shopId, pin }) });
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
    <AuthWrapperOne
      title={
        <>
          매장 직원 <Marked>로그인</Marked>
        </>
      }
      description="매장을 고르고 매장 PIN을 입력하세요. 이 기기는 다음에도 같은 매장을 먼저 보여 줍니다."
      bannerTitle="들어온 주문을 바로, 순서대로"
      bannerDescription="새 주문은 알림음과 함께 자동으로 들어옵니다. 접수 → 제조 중 → 픽업 대기 순서로 눌러 진행하고, 품절과 매출도 여기서 관리하세요."
      pageImage={<BoardArt />}
    >
      <form onSubmit={submit} className="space-y-5">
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
          placeholder="숫자 4~12자리"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={12}
          size="lg"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          error={error || undefined}
          required
        />
        <Button type="submit" size="lg" isLoading={busy} disabled={!shopId} className="w-full">
          로그인
        </Button>
      </form>
    </AuthWrapperOne>
  );
}
