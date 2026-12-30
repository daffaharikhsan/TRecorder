// Mandarin Sederhana → Tradisional versi Taiwan (aksara + istilah: 软件→軟體, 视频→影片).
// Teks Latin/angka tidak tersentuh, jadi aman untuk rapat campuran.
import { Converter } from "opencc-js/cn2t";

let convert: ((s: string) => string) | null = null;
const HAN = /[㐀-鿿]/;

export function toTaiwan(text: string) {
  if (!HAN.test(text)) return text;
  convert ??= Converter({ from: "cn", to: "twp" });
  return convert(text);
}
