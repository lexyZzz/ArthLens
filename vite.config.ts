import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.sqlite*",
        "**/*.db*",
        "**/*.jsonl",
        "**/*.log",
        "**/*.{crt,pem}",
        "**/.git/**",
        "**/state/**",
      ],
    },
    proxy: { "/api": process.env.ARTHLENS_API || "http://127.0.0.1:3100" },
  },
};
