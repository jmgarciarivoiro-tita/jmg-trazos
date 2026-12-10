/** @type {import('next').NextConfig} */
// Export estático para GitHub Pages: https://<usuario>.github.io/<repo>/
// NEXT_PUBLIC_BASE_PATH = "/jmg-trazos" en el build de Pages; vacío en local.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
};
export default nextConfig;
