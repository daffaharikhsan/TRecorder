// Penanda global "sedang merekam/mengunggah" agar link navigasi di dalam aplikasi
// (sidebar, riwayat, keluar) bisa meminta konfirmasi sebelum meninggalkan halaman rekam.

let activeMessage: string | null = null;

export function setLeaveWarning(message: string | null) {
  activeMessage = message;
}

/** true bila boleh pindah halaman (tidak ada proses aktif, atau pengguna setuju). */
export function confirmLeave() {
  return !activeMessage || window.confirm(activeMessage);
}
