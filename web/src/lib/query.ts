"use client";
// Query parameters of the current address. The pages are static files, so ?id=… is read in
// the browser; `undefined` until then (render nothing or a skeleton meanwhile).
import { useEffect, useState } from "react";

export function useQuery(): URLSearchParams | undefined {
  const [params, setParams] = useState<URLSearchParams>();
  useEffect(() => setParams(new URLSearchParams(window.location.search)), []);
  return params;
}
