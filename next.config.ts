import type { NextConfig } from "next";

const config: NextConfig = {
  // Native SQLite driver: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["better-sqlite3"],
  output: "standalone",
};

export default config;
