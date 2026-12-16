// The starting menu, copied into the database the first time it is created (see db.ts).
// After that the menu lives in the database and HQ changes it on the admin screen
// (/console/admin); editing this file has no effect on an existing database.
import { NONE } from './options.ts';
import type { AdminMenu, OptionGroup } from './types.ts';

const ICE = { id: 'ICE', name: 'ICE', price: 0 };
const HOT = { id: 'HOT', name: 'HOT', price: 0 };

/** Option groups shared by several menus. First choice is the default. Prices in KRW. */
export const SEED_OPTION_GROUPS: readonly OptionGroup[] = [
  { id: 'temp', name: '온도', type: 'single', choices: [ICE, HOT] },
  { id: 'temp-ice', name: '온도', type: 'single', choices: [ICE] },
  {
    id: 'size',
    name: '사이즈',
    type: 'single',
    choices: [
      { id: 'R', name: '레귤러', price: 0 },
      { id: 'L', name: '라지', price: 1000 },
    ],
  },
  {
    id: 'shot',
    name: '샷 추가',
    type: 'single',
    choices: [
      { id: NONE, name: '추가 안 함', price: 0 },
      { id: '1', name: '1샷 추가', price: 500 },
      { id: '2', name: '2샷 추가', price: 1000 },
    ],
  },
  {
    id: 'syrup',
    name: '시럽 추가',
    type: 'multi',
    max: 2,
    choices: [
      { id: 'vanilla', name: '바닐라 시럽', price: 500 },
      { id: 'hazelnut', name: '헤이즐넛 시럽', price: 500 },
      { id: 'caramel', name: '카라멜 시럽', price: 500 },
    ],
  },
  {
    id: 'warm',
    name: '데우기',
    type: 'single',
    choices: [
      { id: NONE, name: '그대로', price: 0 },
      { id: 'warm', name: '따뜻하게 데워서', price: 0 },
    ],
  },
];

const COFFEE = ['temp', 'size', 'shot', 'syrup'];

type SeedMenu = Omit<AdminMenu, 'active'>;

/** Photos are in src/client/public/menus; sources and licenses in CREDITS.txt there. */
export const SEED_MENUS: readonly SeedMenu[] = [
  {
    id: 1, name: '아메리카노', category: '커피', price: 4500, badge: 'BEST', image: '/menus/americano.jpg',
    groupIds: COFFEE, description: '고소한 원두 에스프레소에 물을 더한 깔끔한 기본 커피',
  },
  {
    id: 2, name: '카페라떼', category: '커피', price: 5000, image: '/menus/cafe-latte.jpg',
    groupIds: COFFEE, description: '에스프레소와 부드러운 우유가 어우러진 라떼',
  },
  {
    id: 3, name: '바닐라라떼', category: '커피', price: 5500, badge: 'BEST', image: '/menus/vanilla-latte.jpg',
    groupIds: COFFEE, description: '달콤한 바닐라 향을 더한 카페라떼',
  },
  {
    id: 4, name: '카라멜마끼아또', category: '커피', price: 5800, image: '/menus/caramel-macchiato.jpg',
    groupIds: COFFEE, description: '우유 거품 위에 카라멜 소스를 듬뿍 올린 달콤한 커피',
  },
  {
    id: 5, name: '콜드브루', category: '커피', price: 5000, badge: 'NEW', image: '/menus/cold-brew.jpg',
    groupIds: ['temp-ice', 'size', 'syrup'], description: '찬물로 오래 우려 쓴맛은 적고 향은 깊은 커피',
  },
  {
    id: 6, name: '녹차라떼', category: '음료', price: 5500, image: '/menus/green-tea-latte.jpg',
    groupIds: ['temp', 'size'], description: '진한 말차와 우유로 만든 쌉싸름하고 고소한 라떼',
  },
  {
    id: 7, name: '초코라떼', category: '음료', price: 5500, image: '/menus/choco-latte.jpg',
    groupIds: ['temp', 'size'], description: '진한 초콜릿과 우유로 만든 달콤한 음료',
  },
  {
    id: 8, name: '레몬에이드', category: '음료', price: 5800, badge: 'NEW', image: '/menus/lemonade.jpg',
    groupIds: ['temp-ice', 'size'], description: '생레몬과 탄산수로 만든 상큼한 에이드',
  },
  {
    id: 9, name: '치즈케이크', category: '디저트', price: 6500, image: '/menus/cheesecake.jpg',
    groupIds: [], description: '진하고 부드러운 뉴욕 스타일 치즈케이크',
  },
  {
    id: 10, name: '크루아상', category: '디저트', price: 4000, image: '/menus/croissant.jpg',
    groupIds: ['warm'], description: '버터 향 가득한 겹겹이 바삭한 크루아상',
  },
];
