"use client";
// Global drawer and modal, as in the template (app/shared/drawer-views and modal-views): any
// component opens one with useDrawer / useModal. Plus a confirm dialog that returns a promise.
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { PiWarningCircleDuotone, PiXBold } from "react-icons/pi";
import { ActionIcon, Button, Drawer, Modal, Text, Title } from "rizzui";
import type { ModalSize } from "rizzui";
import cn from "@/lib/cn";

type DrawerState = { view: React.ReactNode; isOpen: boolean; placement: "left" | "right"; containerClassName?: string };
const drawerAtom = atom<DrawerState>({ isOpen: false, view: null, placement: "right" });

export function useDrawer() {
  const [state, setState] = useAtom(drawerAtom);
  return {
    ...state,
    openDrawer: (d: Omit<DrawerState, "isOpen">) => setState({ ...d, isOpen: true }),
    closeDrawer: () => setState((s) => ({ ...s, isOpen: false })),
  };
}

type ModalState = { view: React.ReactNode; isOpen: boolean; size?: ModalSize; customSize?: string };
const modalAtom = atom<ModalState>({ isOpen: false, view: null, size: "md" });

export function useModal() {
  const [state, setState] = useAtom(modalAtom);
  return {
    ...state,
    openModal: (m: Omit<ModalState, "isOpen">) => setState({ size: "md", ...m, isOpen: true }),
    closeModal: () => setState((s) => ({ ...s, isOpen: false })),
  };
}

export function GlobalDrawer() {
  const { isOpen, view, placement, closeDrawer, containerClassName } = useDrawer();
  // A confirm dialog over the drawer: clicks in it are outside the drawer but must not close it.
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
      containerClassName={cn("min-w-min max-w-[320px]", containerClassName)}
      className="z-[9999] h-screen"
    >
      {view}
    </Drawer>
  );
}

export function GlobalModal() {
  const { isOpen, view, closeModal, size, customSize } = useModal();
  const pathname = usePathname();
  useEffect(() => {
    closeModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return (
    <Modal isOpen={isOpen} onClose={closeModal} size={size} customSize={customSize} className="z-[9999] [&_.pointer-events-none]:overflow-visible">
      {view}
    </Modal>
  );
}

/** The template's drawer header: title and a close button. */
export function DrawerHeader({ title, onClose }: { title: React.ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-muted px-5 py-[14px]">
      <Title as="h5" className="truncate font-semibold">
        {title}
      </Title>
      <ActionIcon size="sm" variant="text" onClick={onClose} aria-label="닫기">
        <PiXBold className="h-4 w-4" />
      </ActionIcon>
    </div>
  );
}

type ConfirmOptions = { title: string; message?: string; confirmText?: string; danger?: boolean };

/** `if (await confirm({...}))`, in the template's modal (styled like its delete popover). */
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
            <div className="mb-3 flex items-center gap-2.5">
              <PiWarningCircleDuotone className={cn("h-6 w-6 shrink-0", o.danger ? "text-red" : "text-primary")} />
              <Title as="h4" className="text-lg">
                {o.title}
              </Title>
            </div>
            {o.message && <Text className="whitespace-pre-line leading-relaxed text-gray-600">{o.message}</Text>}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => close(false)}>
                아니요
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
