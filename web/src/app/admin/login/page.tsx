"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Password } from "rizzui";
import { DashboardArt } from "@/components/staff/art";
import AuthWrapperOne, { Marked } from "@/components/ui/auth-wrapper";
import { errorMessage } from "@/lib/api";

export default function AdminLogin() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in (another tab, or a refresh): straight in.
  useEffect(() => {
    void fetch("/api/admin/session").then((res) => res.ok && router.replace("/admin"));
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      setPin("");
      if (!res.ok) return setError(await errorMessage(res, "로그인하지 못했습니다."));
      router.replace("/admin");
    } catch {
      setError("서버에 연결하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthWrapperOne
      title={
        <>
          본사 관리에 <Marked>로그인</Marked>하세요.
        </>
      }
      description="매장, 메뉴·가격, 옵션을 관리하고 모든 매장의 주문과 매출을 봅니다. 본사 관리 PIN을 입력하세요."
      bannerTitle="모든 매장의 매출을 한 화면에서"
      bannerDescription="기간과 매장을 골라 매출, 주문, 객단가를 비교하고 메뉴별 판매를 확인하세요. 주문 내역은 엑셀(CSV)로 내려받을 수 있어요."
      pageImage={<DashboardArt />}
    >
      <form onSubmit={submit} className="space-y-5">
        <Password
          label="PIN"
          placeholder="본사 관리 PIN"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={12}
          size="lg"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          error={error || undefined}
          required
          autoFocus
        />
        <Button type="submit" size="lg" isLoading={busy} className="w-full">
          로그인
        </Button>
      </form>
    </AuthWrapperOne>
  );
}
