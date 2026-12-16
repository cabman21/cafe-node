// Toast messages (react-hot-toast, as in the template), and errors shown the same way.
import toast from "react-hot-toast";
import { messageOf } from "./api";

export const notify = (message: string): void => {
  toast(message);
};

export const success = (message: string): void => {
  toast.success(message);
};

/** Shows what went wrong, unless the session ended (the login page shows instead). */
export function fail(e: unknown, fallback: string): void {
  const message = messageOf(e, fallback);
  if (message) toast.error(message);
}
