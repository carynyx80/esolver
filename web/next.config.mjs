/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@called/core"],
  webpack: (config) => {
    // wagmi/walletconnect optional deps
    config.externals.push("pino-pretty", "lokijs", "encoding");
    // @base-org/account (via wagmi baseAccount connector) → @coinbase/cdp-sdk optionally imports x402 packages we never use
    config.resolve.alias = {
      ...config.resolve.alias,
      "@x402/core/client": false,
      "@x402/evm": false,
      "@x402/evm/exact/client": false,
      "@x402/evm/upto/client": false,
      "@x402/svm/exact/client": false,
    };
    return config;
  },
};
export default nextConfig;
