import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // passkey-kit (and its passkey-kit-sdk / sac-sdk deps) ship their source
  // (`main: "src/index.ts"`, no compiled dist) — need transpiling like a
  // local package, not consumed as pre-built JS.
  transpilePackages: ["passkey-kit", "passkey-kit-sdk", "sac-sdk"],
};

export default nextConfig;
