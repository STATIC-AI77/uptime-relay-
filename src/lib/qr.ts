import QRCode from "qrcode";

export async function dataUrlFor(value: string): Promise<string> {
  return QRCode.toDataURL(value, {
    width: 320,
    margin: 1,
    color: { dark: "#080a0cff", light: "#ffffffff" },
  });
}
