import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  root: "app",
  base: "/PRE/",
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [
    VitePWA({
      registerType: "prompt",
      workbox: {
        maximumFileSizeToCacheInBytes: 8000000,
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest,pdf,xlsx}"],
      },
      manifest: {
        name: "SISPLAN FORESTAL",
        short_name: "SISPLAN",
        lang: "es",
        start_url: "/PRE/",
        scope: "/PRE/",
        display: "standalone",
        theme_color: "#104939",
        background_color: "#f5f7f3",
        icons: [192, 512].map((size) => ({
          src: "icon" + size + ".png",
          sizes: size + "x" + size,
          type: "image/png",
        })),
      },
    }),
  ],
});
