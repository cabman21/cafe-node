"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Password } from "rizzui";
import { AuthCard } from "@/components/ui";
import { errorMessage } from "@/lib/api";

export default function AdminLogin() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in (another tab, or a refresh): straight to the console.
  useEffect(() => {
    void fetch("/api/admin/session").then((res) => res.ok && router.replace("/admin"));
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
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
    <AuthCard title="본사 로그인" sub="본사 관리 PIN을 입력하세요.">
      <form onSubmit={submit} className="grid gap-5">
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
          autoFocus
        />
        <Button type="submit" size="lg" isLoading={busy}>
          로그인
        </Button>
      </form>
    </AuthCard>
  );
}
