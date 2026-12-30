"use client";

import { createContext, useContext } from "react";

export const DrawerContext = createContext<() => void>(() => {});
/** Menutup laci riwayat (HP) setelah berpindah halaman. */
export const useCloseDrawer = () => useContext(DrawerContext);
