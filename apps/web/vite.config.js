import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  preview: {
    allowedHosts: ["longle993.io.vn"],
    proxy: {
      "^/api/(checkin-ops|ThieuNhi|GiaoLyVien|Lop|NamHoc|Dashboard)([/?]|$)": {
        target: process.env.CHECKIN_OPS_API_URL || "http://127.0.0.1:5020",
        changeOrigin: true,
      },
      "/api": {
        target: process.env.API_URL || "http://127.0.0.1:5083",
        changeOrigin: true,
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: ["longle993.io.vn"],
    proxy: {
      "^/api/(checkin-ops|ThieuNhi|GiaoLyVien|Lop|NamHoc|Dashboard)([/?]|$)": {
        target: process.env.CHECKIN_OPS_API_URL || "http://127.0.0.1:5020",
        changeOrigin: true,
      },
      "/api": {
        target: process.env.API_URL || "http://127.0.0.1:5080",
        changeOrigin: true,
      },
    },
  },
});
