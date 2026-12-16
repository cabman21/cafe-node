"use client";
// HQ option groups (온도, 사이즈 …): shared by menus; their extra prices apply to every menu using them.
import { useCallback, useEffect, useState } from "react";
import { PiPlusBold, PiTrashBold, PiXBold } from "react-icons/pi";
import { ActionIcon, Badge, Button, Input, Select, Text } from "rizzui";
import type { Catalog, OptionGroup } from "@shared/types.ts";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { useConfirm } from "@/layouts/views";
import { get, send } from "@/lib/api";
import { fail, notify, success } from "@/lib/notify";

const TYPES = [
  { value: "single", label: "하나만 고르기" },
  { value: "multi", label: "여러 개 고르기" },
];

type Choice = { key: number; id?: string; name: string; price: string };
let nextKey = 0;
const toChoice = (c?: OptionGroup["choices"][number]): Choice => ({ key: nextKey++, id: c?.id, name: c?.name ?? "", price: String(c?.price ?? 0) });

function GroupCard({ group, catalog, onSaved, onCancel }: { group?: OptionGroup; catalog: Catalog; onSaved: () => void; onCancel?: () => void }) {
  const confirm = useConfirm();
  const [name, setName] = useState(group?.name ?? "");
  const [type, setType] = useState<"single" | "multi">(group?.type ?? "single");
  const [max, setMax] = useState(group?.max ? String(group.max) : "");
  const [choices, setChoices] = useState<Choice[]>(() => (group?.choices.length ? group.choices.map(toChoice) : [toChoice()]));
  const [busy, setBusy] = useState(false);
  const users = group ? catalog.menus.filter((m) => m.groupIds.includes(group.id)) : [];

  const update = (key: number, patch: Partial<Choice>) => setChoices(choices.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (users.length > 1) {
      const ok = await confirm({ title: "저장할까요?", message: `이 옵션을 쓰는 메뉴 ${users.length}개에 모두 적용됩니다.`, confirmText: "저장" });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const body = {
        name,
        type,
        max: type === "multi" && max ? Number(max) : null,
        choices: choices.map((c) => ({ id: c.id, name: c.name, price: Number(c.price) })),
      };
      const g = group
        ? await send<OptionGroup>(`/api/admin/option-groups/${encodeURIComponent(group.id)}`, "PATCH", body, "저장하지 못했습니다.")
        : await send<OptionGroup>("/api/admin/option-groups", "POST", body, "저장하지 못했습니다.");
      success(`${g.name} 옵션을 저장했어요.${group ? "" : " 메뉴·가격에서 메뉴에 붙여 주세요."}`);
      onSaved();
    } catch (err) {
      fail(err, "저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!group || !(await confirm({ title: `${group.name} 옵션 그룹을 지울까요?`, confirmText: "삭제", danger: true }))) return;
    try {
      await send(`/api/admin/option-groups/${encodeURIComponent(group.id)}`, "DELETE", undefined, "지우지 못했습니다.");
      success(`${group.name} 옵션 그룹을 지웠어요.`);
      onSaved();
    } catch (err) {
      fail(err, "지우지 못했습니다.");
    }
  }

  return (
    <form onSubmit={save} autoComplete="off">
      <Panel
        title={group ? group.name : "새 옵션 그룹"}
        action={
          group && (
            <Badge variant="flat" color={users.length ? "primary" : "secondary"} rounded="pill">
              {users.length ? `메뉴 ${users.length}개 사용` : "사용 안 함"}
            </Badge>
          )
        }
      >
        <div className="grid gap-4 sm:grid-cols-[2fr_1.4fr_1fr]">
          <Input label="그룹 이름" maxLength={20} placeholder="예) 우유 변경" value={name} onChange={(e) => setName(e.target.value)} required />
          <Select
            label="고르는 방식"
            options={TYPES}
            value={type}
            onChange={(v: "single" | "multi") => setType(v)}
            getOptionValue={(o) => o.value}
            displayValue={(v: string) => TYPES.find((t) => t.value === v)?.label ?? ""}
          />
          {type === "multi" && (
            <Input label="최대 개수" type="number" min={1} max={20} placeholder="제한 없음" value={max} onChange={(e) => setMax(e.target.value)} />
          )}
        </div>

        <div className="mt-5 grid gap-2">
          <div className="grid grid-cols-[1fr_9rem_2.25rem] gap-2 text-xs font-semibold text-gray-500">
            <span>선택지</span>
            <span>추가 금액 (원)</span>
          </div>
          {choices.map((c) => (
            <div key={c.key} className="grid grid-cols-[1fr_9rem_2.25rem] items-center gap-2">
              <Input aria-label="선택지 이름" maxLength={20} value={c.name} onChange={(e) => update(c.key, { name: e.target.value })} required />
              <Input aria-label="추가 금액" type="number" min={0} max={1000000} step={100} value={c.price} onChange={(e) => update(c.key, { price: e.target.value })} required />
              <ActionIcon
                variant="outline"
                aria-label="선택지 삭제"
                onClick={() => (choices.length <= 1 ? notify("선택지는 하나 이상 있어야 해요.") : setChoices(choices.filter((x) => x.key !== c.key)))}
              >
                <PiXBold className="h-4 w-4" />
              </ActionIcon>
            </div>
          ))}
          <Button variant="text" size="sm" className="w-fit px-0" onClick={() => setChoices([...choices, toChoice()])}>
            <PiPlusBold className="me-1 h-3.5 w-3.5" />
            선택지 추가
          </Button>
        </div>

        {group && users.length > 0 && <Text className="mt-3 text-xs text-gray-500">사용 메뉴: {users.map((m) => m.name).join(", ")}</Text>}
        {type === "single" && <Text className="mt-1 text-xs text-gray-500">첫 번째 선택지가 기본값입니다.</Text>}

        <div className="mt-5 flex items-center justify-between gap-3">
          <span>
            {group && users.length === 0 && (
              <Button variant="text" color="danger" size="sm" onClick={() => void remove()}>
                <PiTrashBold className="me-1 h-4 w-4" />
                삭제
              </Button>
            )}
          </span>
          <span className="flex gap-2">
            {onCancel && (
              <Button variant="outline" onClick={onCancel}>
                취소
              </Button>
            )}
            <Button type="submit" isLoading={busy}>
              저장
            </Button>
          </span>
        </div>
      </Panel>
    </form>
  );
}

export default function AdminOptions() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [adding, setAdding] = useState(false);
  /** Bumped after a save, so every card starts again from the saved data. */
  const [version, setVersion] = useState(0);

  const load = useCallback(() => {
    get<Catalog>("/api/admin/catalog", "옵션을 불러오지 못했습니다.").then(
      (c) => {
        setCatalog(c);
        setVersion((v) => v + 1);
      },
      (e) => fail(e, "옵션을 불러오지 못했습니다."),
    );
  }, []);
  useEffect(load, [load]);

  return (
    <>
      <PageHeader title="옵션" sub="옵션 그룹(온도, 사이즈 등)은 여러 메뉴가 함께 씁니다. 추가 금액을 바꾸면 그 옵션을 쓰는 모든 메뉴에 적용됩니다.">
        <Button onClick={() => setAdding(true)} disabled={adding}>
          <PiPlusBold className="me-1.5 h-4 w-4" />
          옵션 그룹 추가
        </Button>
      </PageHeader>
      {catalog && (
        <div className="grid gap-5 2xl:grid-cols-2">
          {adding && (
            <GroupCard
              catalog={catalog}
              onCancel={() => setAdding(false)}
              onSaved={() => {
                setAdding(false);
                load();
              }}
            />
          )}
          {catalog.groups.map((g) => (
            <GroupCard key={`${g.id}-${version}`} group={g} catalog={catalog} onSaved={load} />
          ))}
          {!adding && catalog.groups.length === 0 && <Empty>옵션 그룹이 없습니다.</Empty>}
        </div>
      )}
    </>
  );
}
