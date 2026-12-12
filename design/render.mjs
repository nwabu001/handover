import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";
const fonts = ["Inter-Regular","Inter-Medium","Inter-SemiBold","Inter-Bold","Inter-ExtraBold"].map(f=>`/usr/share/fonts/opentype/inter/${f}.otf`);
const out = process.argv[2];
function render(src, w, dest) {
  const r = new Resvg(readFileSync(src, "utf8"), { fitTo: { mode: "width", value: w }, font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: "Inter" } });
  writeFileSync(dest, r.render().asPng());
}
render("src/favicon.svg", 32, `${out}/favicon-32.png`);
render("src/touch.svg", 180, `${out}/apple-touch-icon.png`);
render("src/touch.svg", 192, `${out}/icon-192.png`);
render("src/touch.svg", 512, `${out}/icon-512.png`);
render("src/og.svg", 1200, `${out}/og.png`);
