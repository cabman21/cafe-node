// QR code for a shop's tables and counter: a printable card (PNG) with the brand, the shop
// name and a QR code that opens the menu of that shop.
import QRCode from 'qrcode';
import type { ShopDto } from '../types.ts';
import { byId } from './admin-common.ts';

const BRAND = import.meta.env.VITE_BRAND_NAME as string;
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/** The address customers open: this site's address, which is what the QR code points at. */
export const customerLink = (shop: ShopDto): string => `${location.origin}/?shop=${encodeURIComponent(shop.id)}`;

/** Addresses only this computer or this network can open: a QR code for them is useless to customers. */
const isLocal = (): boolean =>
  location.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

/** 1200 x 1600 card, A6 / table-tent proportions, printable at 300 dpi up to about 10 cm wide. */
async function card(shop: ShopDto): Promise<HTMLCanvasElement> {
  const qr = document.createElement('canvas');
  // High error correction: still scans when the print is scratched or a little wet.
  await QRCode.toCanvas(qr, customerLink(shop), { width: 840, margin: 2, errorCorrectionLevel: 'H', color: { dark: '#2f1d11', light: '#ffffff' } });

  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 1600;
  const g = c.getContext('2d');
  if (!g) throw new Error('이 브라우저에서는 QR 이미지를 만들 수 없습니다.');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#4a2f1d';
  g.fillRect(0, 0, c.width, 230);

  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = `800 84px ${FONT}`;
  g.fillText(BRAND, 600, 150, 1080);

  g.fillStyle = '#221a15';
  g.font = `800 72px ${FONT}`;
  g.fillText(shop.name, 600, 350, 1080);

  g.drawImage(qr, 180, 410, 840, 840);

  g.font = `700 60px ${FONT}`;
  g.fillText('QR 찍고 바로 주문하세요', 600, 1360, 1080);
  g.fillStyle = '#7d726a';
  g.font = `400 40px ${FONT}`;
  g.fillText('줄 서지 않고 앱으로 주문 · 결제', 600, 1430, 1080);
  g.font = `400 30px ${FONT}`;
  g.fillText(customerLink(shop).replace(/^https?:\/\//, ''), 600, 1530, 1080);
  return c;
}

/** Opens the QR dialog for a shop: preview, PNG download, and a warning on a local address. */
export async function showQr(shop: ShopDto): Promise<void> {
  const dialog = byId<HTMLDialogElement>('qrDialog');
  byId('qrTitle').textContent = `${shop.name} QR 코드`;
  byId('qrWarn').hidden = !isLocal();
  byId('qrLink').textContent = customerLink(shop);
  const canvas = await card(shop);
  const url = canvas.toDataURL('image/png');
  byId<HTMLImageElement>('qrImage').src = url;
  const download = byId<HTMLAnchorElement>('qrDownload');
  download.href = url;
  download.download = `qr-${shop.id}.png`;
  dialog.showModal();
}

byId('qrClose').addEventListener('click', () => byId<HTMLDialogElement>('qrDialog').close());
