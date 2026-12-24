/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    // Disables the built-in Next.js image optimization proxy so user-provided
    // external HTTPS image URLs render without runtime domain allowlist errors.
    unoptimized: true,
  },
};

module.exports = nextConfig;
