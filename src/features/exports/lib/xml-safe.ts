/** Karakter yang tidak sah di XML 1.0: satu saja membuat Word menolak membuka berkas. */
const ILLEGAL = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/** Salinan data dengan semua teksnya aman untuk XML. */
export function xmlSafe<T>(data: T): T {
  return JSON.parse(JSON.stringify(data), (_key, v) => (typeof v === "string" ? v.replace(ILLEGAL, "") : v));
}
