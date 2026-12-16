// HQ page, "메뉴·가격" and "옵션" tabs: the franchise menu, prices, photos and option groups.
import type { AdminMenu, Catalog, OptionGroup } from '../types.ts';
import { adminFetch, adminSend, byId, input, report } from './admin-common.ts';
import { errorMessage, esc, photo, readJson, toast, won } from './common.ts';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let catalog: Catalog = { menus: [], groups: [] };

async function fetchCatalog(): Promise<void> {
  const res = await adminFetch('/api/admin/catalog');
  if (!res.ok) throw new Error(await errorMessage(res, '메뉴를 불러오지 못했습니다.'));
  catalog = await readJson<Catalog>(res);
}

/** "ICE/HOT", "레귤러/라지 +1,000원" */
function choicesText(g: OptionGroup): string {
  return g.choices.map((c) => (c.price ? `${c.name} +${won(c.price)}` : c.name)).join(' / ');
}

// ================================================================ menus

export async function loadMenus(): Promise<void> {
  try {
    await fetchCatalog();
    renderMenus();
  } catch (e) {
    report(e, '메뉴를 불러오지 못했습니다.', toast);
  }
}

function renderMenus(): void {
  const onSale = catalog.menus.filter((m) => m.active).length;
  byId('menuCount').textContent = `(판매 중 ${onSale} · 전체 ${catalog.menus.length})`;

  // Categories in the order their first menu appears, as customers see them.
  const categories = [...new Set(catalog.menus.map((m) => m.category))];
  byId('categories').innerHTML = categories.map((c) => `<option value="${esc(c)}">`).join('');

  const groupName = (id: string): string => catalog.groups.find((g) => g.id === id)?.name ?? '?';
  const position = (m: AdminMenu): number => catalog.menus.indexOf(m);
  byId('menuList').innerHTML = categories
    .map(
      (cat) => `
      <h3 class="cat">${esc(cat)}</h3>
      ${catalog.menus
        .filter((m) => m.category === cat)
        .map(
          (m) => `
        <div class="mrow ${m.active ? '' : 'off'}">
          <img src="${esc(photo(m.image))}" alt="">
          <div class="info">
            <div class="n">${esc(m.name)} ${m.badge ? `<span class="tag ${m.badge}">${m.badge}</span>` : ''}
              ${m.active ? '' : '<span class="state off">판매 종료</span>'}</div>
            <div class="sub">${m.groupIds.length ? m.groupIds.map((id) => esc(groupName(id))).join(' · ') : '옵션 없음'}</div>
          </div>
          <span class="p">${won(m.price)}</span>
          <span class="btns">
            <button data-move="-1" data-id="${m.id}" aria-label="${esc(m.name)} 위로" ${position(m) === 0 ? 'disabled' : ''}>↑</button>
            <button data-move="1" data-id="${m.id}" aria-label="${esc(m.name)} 아래로" ${position(m) === catalog.menus.length - 1 ? 'disabled' : ''}>↓</button>
            <button data-edit="${m.id}">수정</button>
          </span>
        </div>`,
        )
        .join('')}`,
    )
    .join('');

  const list = byId('menuList');
  list.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openEditor(catalog.menus.find((m) => m.id === Number(b.dataset.edit)))),
  );
  list.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) =>
    b.addEventListener('click', () => void move(Number(b.dataset.id), Number(b.dataset.move))),
  );
}

async function move(id: number, direction: number): Promise<void> {
  try {
    const res = await adminSend(`/api/admin/menus/${id}/move`, 'POST', { direction });
    if (!res.ok) throw new Error(await errorMessage(res, '순서를 바꾸지 못했습니다.'));
    catalog.menus = await readJson<AdminMenu[]>(res);
    renderMenus();
  } catch (e) {
    report(e, '순서를 바꾸지 못했습니다.', toast);
  }
}

// ---------------------------------------------------------------- menu editor

const dialog = byId<HTMLDialogElement>('menuDialog');
const form = byId<HTMLFormElement>('menuForm');
const photoFile = byId<HTMLInputElement>('photoFile');
let editing: AdminMenu | undefined; // undefined: a new menu
let newPhoto: File | undefined;
let previewUrl: string | undefined;

function setPreview(url: string): void {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = url.startsWith('blob:') ? url : undefined;
  byId<HTMLImageElement>('menuPhoto').src = url;
}

function openEditor(menu?: AdminMenu): void {
  editing = menu;
  newPhoto = undefined;
  photoFile.value = '';
  byId('menuErr').textContent = '';
  byId('menuDialogTitle').textContent = menu ? `메뉴 수정 · ${menu.name}` : '메뉴 추가';
  setPreview(photo(menu?.image ?? ''));

  input(form, 'name').value = menu?.name ?? '';
  input(form, 'category').value = menu?.category ?? '';
  input(form, 'price').value = menu ? String(menu.price) : '';
  input<HTMLTextAreaElement>(form, 'description').value = menu?.description ?? '';
  input<HTMLSelectElement>(form, 'badge').value = menu?.badge ?? '';
  input(form, 'active').checked = menu?.active ?? true;

  byId('groupChecks').innerHTML = catalog.groups.length
    ? catalog.groups
        .map(
          (g) => `
      <label class="check">
        <input type="checkbox" name="group" value="${esc(g.id)}" ${menu?.groupIds.includes(g.id) ? 'checked' : ''}>
        <span><b>${esc(g.name)}</b> <small>${esc(choicesText(g))}</small></span>
      </label>`,
        )
        .join('')
    : '<span class="muted">옵션 그룹이 없습니다. "옵션" 탭에서 만들 수 있어요.</span>';

  dialog.showModal();
  input(form, 'name').focus();
}

byId('newMenuBtn').addEventListener('click', () => openEditor());
byId('menuClose').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});

photoFile.addEventListener('change', () => {
  const file = photoFile.files?.[0];
  if (!file) return;
  if (!PHOTO_TYPES.includes(file.type) || file.size > MAX_PHOTO_BYTES) {
    toast('JPG, PNG, WEBP 사진만 5MB까지 올릴 수 있어요.');
    photoFile.value = '';
    return;
  }
  newPhoto = file;
  setPreview(URL.createObjectURL(file));
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  void saveMenu();
});

async function saveMenu(): Promise<void> {
  const price = Number(input(form, 'price').value);
  const body = {
    name: input(form, 'name').value,
    category: input(form, 'category').value,
    price,
    description: input<HTMLTextAreaElement>(form, 'description').value,
    badge: input<HTMLSelectElement>(form, 'badge').value || null,
    // In the order of the option list, which is the order customers see them.
    groupIds: [...form.querySelectorAll<HTMLInputElement>('input[name="group"]:checked')].map((c) => c.value),
    active: input(form, 'active').checked,
  };
  if (editing && editing.price !== price &&
      !confirm(`${editing.name} 가격을 ${won(editing.price)} → ${won(price)}으로 바꿀까요?\n모든 매장에 다음 주문부터 적용됩니다.`)) {
    return;
  }
  if (editing?.active && !body.active && !confirm(`${editing.name}을(를) 판매 종료할까요? 모든 매장 메뉴판에서 빠집니다.`)) {
    return;
  }

  const save = byId<HTMLButtonElement>('menuSave');
  save.disabled = true;
  try {
    const res = editing
      ? await adminSend(`/api/admin/menus/${editing.id}`, 'PATCH', body)
      : await adminSend('/api/admin/menus', 'POST', body);
    if (!res.ok) throw new Error(await errorMessage(res, '저장하지 못했습니다.'));
    const menu = await readJson<AdminMenu>(res);

    if (newPhoto) {
      const up = await adminFetch(`/api/admin/menus/${menu.id}/image`, {
        method: 'PUT',
        headers: { 'Content-Type': newPhoto.type },
        body: newPhoto,
      });
      if (!up.ok) {
        // The menu is saved; only the photo failed. Keep the editor open on the saved menu.
        editing = menu;
        throw new Error(`메뉴는 저장했지만 사진을 올리지 못했습니다: ${await errorMessage(up, '')}`);
      }
    }
    dialog.close();
    toast(editing ? `${menu.name} 저장했어요.` : `${menu.name}을(를) 추가했어요.`);
    await loadMenus();
  } catch (err) {
    report(err, '저장하지 못했습니다.', (m) => (byId('menuErr').textContent = m));
  } finally {
    save.disabled = false;
  }
}

// ================================================================ option groups

export async function loadOptions(): Promise<void> {
  try {
    await fetchCatalog();
    renderGroups();
  } catch (e) {
    report(e, '옵션을 불러오지 못했습니다.', toast);
  }
}

function choiceRow(c?: { id: string; name: string; price: number }): string {
  return `
    <tr>
      <td><input type="hidden" name="cid" value="${esc(c?.id ?? '')}"><input type="text" name="cname" value="${esc(c?.name ?? '')}" maxlength="20" required aria-label="선택지 이름"></td>
      <td><input type="number" name="cprice" value="${c?.price ?? 0}" min="0" max="1000000" step="100" required aria-label="추가 금액"></td>
      <td><button type="button" class="del" aria-label="선택지 삭제">✕</button></td>
    </tr>`;
}

function groupCard(g?: OptionGroup): string {
  const users = g ? catalog.menus.filter((m) => m.groupIds.includes(g.id)) : [];
  const multi = g?.type === 'multi';
  return `
    <form class="card og" data-id="${esc(g?.id ?? '')}" autocomplete="off">
      <div class="row2">
        <label class="field">그룹 이름<input type="text" name="name" value="${esc(g?.name ?? '')}" maxlength="20" required placeholder="예) 우유 변경"></label>
        <label class="field">고르는 방식
          <select name="type">
            <option value="single" ${multi ? '' : 'selected'}>하나만 고르기</option>
            <option value="multi" ${multi ? 'selected' : ''}>여러 개 고르기</option>
          </select>
        </label>
        <label class="field" ${multi ? '' : 'hidden'} data-max>최대 개수<input type="number" name="max" value="${g?.max ?? ''}" min="1" max="20" placeholder="제한 없음"></label>
      </div>
      <table class="choices">
        <thead><tr><th>선택지</th><th style="width: 30%">추가 금액 (원)</th><th style="width: 48px"></th></tr></thead>
        <tbody>${(g?.choices ?? [undefined]).map((c) => choiceRow(c)).join('')}</tbody>
      </table>
      <button type="button" class="add-choice">＋ 선택지 추가</button>
      <div class="used muted">${g ? (users.length ? `사용 메뉴 ${users.length}개: ${users.map((m) => esc(m.name)).join(', ')}` : '아직 쓰는 메뉴가 없어요.') : '새 옵션 그룹'}</div>
      <div class="actions">
        <span>${g && users.length === 0 ? '<button type="button" class="ghost danger" data-delete>삭제</button>' : ''}</span>
        <span>${g ? '' : '<button type="button" class="ghost" data-cancel>취소</button> '}<button class="primary" type="submit">저장</button></span>
      </div>
    </form>`;
}

function renderGroups(): void {
  byId('groupList').innerHTML = catalog.groups.map((g) => groupCard(g)).join('');
  byId('groupList').querySelectorAll<HTMLFormElement>('form.og').forEach(wireGroup);
}

function wireGroup(f: HTMLFormElement): void {
  const tbody = f.querySelector('tbody');
  const wireRows = (): void => {
    f.querySelectorAll<HTMLButtonElement>('.del').forEach((b) => {
      b.onclick = () => {
        if ((tbody?.rows.length ?? 0) <= 1) return toast('선택지는 하나 이상 있어야 해요.');
        b.closest('tr')?.remove();
      };
    });
  };
  wireRows();
  f.querySelector<HTMLButtonElement>('.add-choice')?.addEventListener('click', () => {
    tbody?.insertAdjacentHTML('beforeend', choiceRow());
    wireRows();
    tbody?.querySelector<HTMLInputElement>('tr:last-child input[name="cname"]')?.focus();
  });
  input<HTMLSelectElement>(f, 'type').addEventListener('change', (e) => {
    const maxField = f.querySelector<HTMLElement>('[data-max]');
    if (maxField) maxField.hidden = (e.target as HTMLSelectElement).value !== 'multi';
  });
  f.querySelector('[data-cancel]')?.addEventListener('click', () => f.remove());
  f.querySelector('[data-delete]')?.addEventListener('click', () => void deleteGroup(f.dataset.id ?? ''));
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    void saveGroup(f);
  });
}

byId('newGroupBtn').addEventListener('click', () => {
  byId('groupList').insertAdjacentHTML('afterbegin', groupCard());
  const f = byId('groupList').querySelector<HTMLFormElement>('form.og');
  if (f) {
    wireGroup(f);
    input(f, 'name').focus();
  }
});

async function saveGroup(f: HTMLFormElement): Promise<void> {
  const id = f.dataset.id ?? '';
  const type = input<HTMLSelectElement>(f, 'type').value;
  const max = input(f, 'max').value;
  const body = {
    name: input(f, 'name').value,
    type,
    max: type === 'multi' && max ? Number(max) : null,
    choices: [...f.querySelectorAll('tbody tr')].map((tr) => ({
      id: tr.querySelector<HTMLInputElement>('[name="cid"]')?.value || undefined,
      name: tr.querySelector<HTMLInputElement>('[name="cname"]')?.value ?? '',
      price: Number(tr.querySelector<HTMLInputElement>('[name="cprice"]')?.value ?? 0),
    })),
  };
  const users = catalog.menus.filter((m) => m.groupIds.includes(id));
  if (users.length > 1 && !confirm(`이 옵션을 쓰는 메뉴 ${users.length}개에 모두 적용됩니다. 저장할까요?`)) return;
  try {
    const res = id
      ? await adminSend(`/api/admin/option-groups/${encodeURIComponent(id)}`, 'PATCH', body)
      : await adminSend('/api/admin/option-groups', 'POST', body);
    if (!res.ok) throw new Error(await errorMessage(res, '저장하지 못했습니다.'));
    const g = await readJson<OptionGroup>(res);
    toast(`${g.name} 옵션을 저장했어요.${id ? '' : ' 메뉴·가격 탭에서 메뉴에 붙여 주세요.'}`);
    await loadOptions();
  } catch (e) {
    report(e, '저장하지 못했습니다.', toast);
  }
}

async function deleteGroup(id: string): Promise<void> {
  const g = catalog.groups.find((x) => x.id === id);
  if (!g || !confirm(`${g.name} 옵션 그룹을 지울까요?`)) return;
  try {
    const res = await adminSend(`/api/admin/option-groups/${encodeURIComponent(id)}`, 'DELETE');
    if (!res.ok) throw new Error(await errorMessage(res, '지우지 못했습니다.'));
    toast(`${g.name} 옵션 그룹을 지웠어요.`);
    await loadOptions();
  } catch (e) {
    report(e, '지우지 못했습니다.', toast);
  }
}
