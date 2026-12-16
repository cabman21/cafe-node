"use client";
// QR code for a shop's tables and counter: a printable card (PNG) with the brand, the shop
// name and a QR code that opens the menu of that shop.
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Alert, Button, Text, Title } from "rizzui";
import type { ShopDto } from "@shared/types.ts";
import { BRAND } from "@/lib/format";

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/** The address customers open: this site, which is what the QR code points at. */
export const customerLink = (shop: ShopDto): string => `${location.origin}/?shop=${encodeURIComponent(shop.id)}`;

/** Addresses only this computer or this network can open: a QR code for them is useless to customers. */
const isLocal = (): boolean =>
  location.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

/** 1200 x 1600 card, A6 / table-tent proportions, printable at 300 dpi up to about 10 cm wide. */
async function card(shop: ShopDto): Promise<string> {
  const qr = document.createElement("canvas");
  // High error correction: still scans when the print is scratched or a little wet.
  await QRCode.toCanvas(qr, customerLink(shop), { width: 840, margin: 2, errorCorrectionLevel: "H", color: { dark: "#2f1d11", light: "#ffffff" } });

  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1600;
  const g = c.getContext("2d");
  if (!g) throw new Error("이 브라우저에서는 QR 이미지를 만들 수 없습니다.");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#4a2f1d";
  g.fillRect(0, 0, c.width, 230);

  g.textAlign = "center";
  g.fillStyle = "#ffffff";
  g.font = `800 84px ${FONT}`;
  g.fillText(BRAND, 600, 150, 1080);

  g.fillStyle = "#221a15";
  g.font = `800 72px ${FONT}`;
  g.fillText(shop.name, 600, 350, 1080);

  g.drawImage(qr, 180, 410, 840, 840);

  g.font = `700 60px ${FONT}`;
  g.fillText("QR 찍고 바로 주문하세요", 600, 1360, 1080);
  g.fillStyle = "#7d726a";
  g.font = `400 40px ${FONT}`;
  g.fillText("줄 서지 않고 앱으로 주문 · 결제", 600, 1430, 1080);
  g.font = `400 30px ${FONT}`;
  g.fillText(customerLink(shop).replace(/^https?:\/\//, ""), 600, 1530, 1080);
  return c.toDataURL("image/png");
}

export default function ShopQr({ shop, onClose }: { shop: ShopDto; onClose: () => void }) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    card(shop).then(setUrl, (e: unknown) => setError(e instanceof Error ? e.message : "QR 코드를 만들지 못했습니다."));
  }, [shop]);

  return (
    <div className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <Title as="h4" className="text-lg">
          {shop.name} QR 코드
        </Title>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-md p-1 text-xl text-gray-500 hover:bg-gray-100">
          ✕
        </button>
      </div>
      {isLocal() && (
        <Alert color="warning" className="mb-4">
          <Text>
            지금 주소는 이 컴퓨터(또는 같은 와이파이)에서만 열려요. 손님용 QR은 <b>배포한 https 주소</b>로 본사 화면에 들어가서 만드세요.
          </Text>
        </Alert>
      )}
      {error && <Text className="text-red">{error}</Text>}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`${shop.name} QR 코드 카드`} className="mx-auto w-full max-w-[300px] rounded-lg border border-muted" />
      )}
      <Text className="mt-3 break-all text-center text-xs text-gray-500">{customerLink(shop)}</Text>
      <Text className="mt-2 text-center text-xs text-gray-500">
        테이블·카운터에 붙이세요. 손님이 찍으면 이 매장 메뉴판이 바로 열립니다. 인쇄할 때는 가로 7cm 이상을 권해요.
      </Text>
      <a href={url} download={`qr-${shop.id}.png`} className="mt-5 block" aria-disabled={!url}>
        <Button as="span" className="w-full" disabled={!url}>
          PNG 내려받기 (인쇄용)
        </Button>
      </a>
    </div>
  );
}
