"use client";
// Create/edit form for an option group: name, how many can be chosen, and its choices.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PiPlusBold, PiTrashBold } from "react-icons/pi";
import { ActionIcon, AdvancedRadio, Button, Input, RadioGroup, Text } from "rizzui";
import type { AdminMenu, OptionGroup } from "@shared/types.ts";
import { FormFooter, FormGroup, FormNav, FormSections } from "@/components/ui/form";
import { useConfirm } from "@/layouts/views";
import { call, errorMessage, messageOf, send } from "@/lib/api";
import { success } from "@/lib/notify";

const SECTIONS = [
  { id: "basic", label: "기본 정보" },
  { id: "choices", label: "선택지" },
];
const MAX_CHOICES = 20;
type Row = { key: number; id?: string; name: string; price: string };
let nextKey = 1;

export default function OptionForm({ group, users = [] }: { group?: OptionGroup; users?: AdminMenu[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const editing = !!group;
  const [name, setName] = useState(group?.name ?? "");
  const [type, setType] = useState<OptionGroup["type"]>(group?.type ?? "single");
  const [max, setMax] = useState(group?.max ? String(group.max) : "");
  const [rows, setRows] = useState<Row[]>(() =>
    group ? group.choices.map((c) => ({ key: nextKey++, id: c.id, name: c.name, price: String(c.price) })) : [{ key: nextKey++, name: "", price: "0" }],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const choices = rows.map((r) => ({ ...(r.id ? { id: r.id } : {}), name: r.name.trim(), price: Number(r.price) }));
    if (choices.some((c) => !Number.isInteger(c.price) || c.price < 0)) return setError("추가 금액은 0 이상의 정수로 입력해 주세요.");
    const body = { name, type, max: type === "multi" && max ? Number(max) : null, choices };
    setBusy(true);
    try {
      if (editing) await send(`/api/admin/option-groups/${encodeURIComponent(group.id)}`, "PATCH", body);
      else await send("/api/admin/option-groups", "POST", body);
      success(editing ? `${name} 옵션을 저장했습니다.` : `${name} 옵션을 추가했습니다.`);
      router.push("/admin/options");
    } catch (err) {
      const m = messageOf(err, "저장하지 못했습니다.");
      if (m) setError(m);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!group) return;
    const ok = await confirm({ title: `${group.name} 옵션을 지울까요?`, message: "지운 옵션은 되살릴 수 없어요. 지난 주문에 적힌 옵션은 그대로 남습니다.", confirmText: "지우기", danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await call(`/api/admin/option-groups/${encodeURIComponent(group.id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await errorMessage(res, "지우지 못했습니다."));
      success(`${group.name} 옵션을 지웠습니다.`);
      router.push("/admin/options");
    } catch (err) {
      const m = messageOf(err, "지우지 못했습니다.");
      if (m) setError(m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="@container">
      <FormNav items={SECTIONS} />
      <FormSections>
        <FormGroup
          id="basic"
          title="기본 정보"
          description={
            editing && users.length > 0
              ? `이 옵션을 쓰는 메뉴 ${users.length}개에 함께 바뀝니다: ${users.map((m) => m.name).join(", ")}`
              : "메뉴 상세 창에서 손님이 보는 옵션 이름과 고르는 방식입니다."
          }
        >
          <Input label="옵션 이름" placeholder="예) 온도, 사이즈, 시럽 추가" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required className="@2xl:col-span-2" />
          <div className="@2xl:col-span-2">
            <Text className="mb-1.5 font-medium">고르는 방식</Text>
            <RadioGroup value={type} setValue={(v) => setType(v as OptionGroup["type"])} className="grid gap-3 @lg:grid-cols-2">
              <AdvancedRadio name="type" value="single" checked={type === "single"} onChange={() => setType("single")} className="[&_.rizzui-advanced-radio]:px-4 [&_.rizzui-advanced-radio]:py-3">
                <span className="block font-semibold text-gray-900">하나 고르기</span>
                <span className="mt-0.5 block text-xs text-gray-500">반드시 하나. 첫 선택지가 기본값이에요. 예) HOT / ICE</span>
              </AdvancedRadio>
              <AdvancedRadio name="type" value="multi" checked={type === "multi"} onChange={() => setType("multi")} className="[&_.rizzui-advanced-radio]:px-4 [&_.rizzui-advanced-radio]:py-3">
                <span className="block font-semibold text-gray-900">여러 개 고르기</span>
                <span className="mt-0.5 block text-xs text-gray-500">안 골라도 되고, 여러 개를 함께. 예) 샷 추가, 시럽</span>
              </AdvancedRadio>
            </RadioGroup>
          </div>
          {type === "multi" && (
            <Input
              type="number"
              label="최대 선택 개수"
              placeholder="제한 없음"
              value={max}
              onChange={(e) => setMax(e.target.value)}
              min={1}
              max={rows.length}
              helperText={`비워 두면 제한 없이 ${rows.length}개까지 고를 수 있어요.`}
            />
          )}
        </FormGroup>

        <FormGroup id="choices" title="선택지" description={`손님 화면에 이 순서대로 나옵니다. 추가 금액은 메뉴 가격에 더해져요. ${MAX_CHOICES}개까지.`}>
          <div className="grid gap-3 @2xl:col-span-2">
            {rows.map((r, i) => (
              <div key={r.key} className="flex items-end gap-3">
                <Input
                  label={i === 0 ? "선택지 이름" : undefined}
                  aria-label={`선택지 ${i + 1} 이름`}
                  placeholder={type === "single" && i === 0 ? "예) HOT (기본값)" : "예) 샷 추가"}
                  value={r.name}
                  onChange={(e) => setRow(r.key, { name: e.target.value })}
                  maxLength={20}
                  required
                  className="flex-1"
                />
                <Input
                  type="number"
                  label={i === 0 ? "추가 금액" : undefined}
                  aria-label={`선택지 ${i + 1} 추가 금액`}
                  value={r.price}
                  onChange={(e) => setRow(r.key, { price: e.target.value })}
                  min={0}
                  step={100}
                  suffix="원"
                  required
                  className="w-36"
                />
                <ActionIcon
                  variant="outline"
                  aria-label={`선택지 ${i + 1} 빼기`}
                  disabled={rows.length === 1}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  className="mb-0.5 shrink-0 hover:border-red hover:text-red"
                >
                  <PiTrashBold className="h-4 w-4" />
                </ActionIcon>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= MAX_CHOICES}
              onClick={() => setRows((rs) => [...rs, { key: nextKey++, name: "", price: "0" }])}
              className="w-full border-dashed @lg:w-auto @lg:justify-self-start"
            >
              <PiPlusBold className="me-1.5 h-4 w-4" />
              선택지 추가
            </Button>
          </div>
        </FormGroup>
      </FormSections>
      {error && (
        <Text role="alert" className="mb-4 rounded-lg bg-red-lighter px-4 py-3 text-sm text-red-dark">
          {error}
        </Text>
      )}
      <FormFooter submitText={editing ? "저장" : "옵션 추가"} onAlt={() => router.push("/admin/options")} busy={busy}>
        {editing && (
          <Button
            type="button"
            variant="text"
            color="danger"
            onClick={() => void remove()}
            disabled={busy || users.length > 0}
            title={users.length > 0 ? "이 옵션을 쓰는 메뉴가 있어 지울 수 없어요." : undefined}
          >
            <PiTrashBold className="me-1.5 h-4 w-4" />
            옵션 지우기
          </Button>
        )}
      </FormFooter>
    </form>
  );
}
