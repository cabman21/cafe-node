"use client";
// Global drawer and modal, as in the Isomorphic template (app/shared/drawer-views and
// modal-views): any component opens one with useDrawer / useModal. Plus a confirm dialog.
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Button, Drawer, Modal, Text, Title } from "rizzui";
import type { ModalSize } from "rizzui";
import cn from "@/lib/cn";

// ---------------------------------------------------------------- drawer

export type DrawerPlacements = "left" | "right" | "top" | "bottom";

type DrawerState = {
  view: React.ReactNode;
  isOpen: boolean;
  placement: DrawerPlacements;
  containerClassName?: string;
};

const drawerAtom = atom<DrawerState>({ isOpen: false, view: null, placement: "right" });

export function useDrawer() {
  const [state, setState] = useAtom(drawerAtom);
  return {
    ...state,
    openDrawer: (d: { view: React.ReactNode; placement: DrawerPlacements; containerClassName?: string }) =>
      setState({ ...d, isOpen: true }),
    closeDrawer: () => setState((s) => ({ ...s, isOpen: false })),
  };
}

export function GlobalDrawer() {
  const { isOpen, view, placement, closeDrawer, containerClassName } = useDrawer();
  // A confirm dialog over a drawer form: clicks in the dialog are outside the drawer, but
  // must not close it (and lose what was typed).
  const modalOpen = useAtomValue(modalAtom).isOpen;
  const pathname = usePathname();
  useEffect(() => {
    closeDrawer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={() => !modalOpen && closeDrawer()}
      placement={placement}
      overlayClassName="dark:bg-opacity-40 dark:backdrop-blur-md"
      containerClassName={cn("dark:bg-gray-100 min-w-min max-w-[320px]", containerClassName)}
      className="z-[9999] h-screen"
    >
      {view}
    </Drawer>
  );
}

// ---------------------------------------------------------------- modal

type ModalState = { view: React.ReactNode; isOpen: boolean; customSize?: string; size?: ModalSize };

const modalAtom = atom<ModalState>({ isOpen: false, view: null, size: "md" });

export function useModal() {
  const [state, setState] = useAtom(modalAtom);
  return {
    ...state,
    openModal: (m: { view: React.ReactNode; customSize?: string; size?: ModalSize }) =>
      setState({ size: "md", ...m, isOpen: true }),
    closeModal: () => setState((s) => ({ ...s, isOpen: false })),
  };
}

export function GlobalModal() {
  const { isOpen, view, closeModal, customSize, size } = useModal();
  const pathname = usePathname();
  useEffect(() => {
    closeModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeModal}
      customSize={customSize}
      size={size}
      overlayClassName="dark:bg-opacity-40 dark:backdrop-blur-lg"
      containerClassName="dark:bg-gray-100"
      className="z-[9999] [&_.pointer-events-none]:overflow-visible"
    >
      {view}
    </Modal>
  );
}

// ---------------------------------------------------------------- confirm

type ConfirmOptions = { title: string; message?: string; confirmText?: string; danger?: boolean };

/** confirm() in the template's modal: `if (await confirm({...}))`. */
export function useConfirm() {
  const setModal = useSetAtom(modalAtom);
  return (o: ConfirmOptions): Promise<boolean> =>
    new Promise((resolve) => {
      const close = (answer: boolean) => {
        setModal((s) => ({ ...s, isOpen: false }));
        resolve(answer);
      };
      setModal({
        isOpen: true,
        size: "sm",
        view: (
          <div className="p-6">
            <Title as="h4" className="mb-2 text-lg">
              {o.title}
            </Title>
            {o.message && <Text className="whitespace-pre-line text-gray-600">{o.message}</Text>}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => close(false)}>
                취소
              </Button>
              <Button color={o.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
                {o.confirmText ?? "확인"}
              </Button>
            </div>
          </div>
        ),
      });
    });
}

/** A titled panel for a drawer form: header with close button, scrolling body, footer. */
export function DrawerPanel({
  title,
  children,
  footer,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex items-center justify-between border-b border-muted px-5 py-4">
        <Title as="h4" className="text-lg">
          {title}
        </Title>
        <button type="button" onClick={onClose} aria-label="닫기" className="rounded-md p-1 text-xl text-gray-500 hover:bg-gray-100">
          ✕
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="border-t border-muted px-5 py-4">{footer}</div>}
    </div>
  );
}
