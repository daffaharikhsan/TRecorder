// Perkiraan "bobot" teks untuk batas token (murni, dipakai server & tes).

const CJK = /[　-鿿가-힯＀-￯]/g;

/** "Bobot" teks ≈ jumlah karakter, tapi aksara CJK dihitung 3× karena jauh lebih padat token
 *  (dan hasil terjemahannya ke Indonesia jauh lebih panjang). */
export function textCost(s: string) {
  return s.length + 2 * (s.match(CJK)?.length ?? 0);
}
