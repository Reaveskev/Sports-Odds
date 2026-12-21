/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  output: "export",
  exportPathMap: async function (
    defaultPathMap,
    { dev, dir, outDir, distDir, buildId },
  ) {
    return {
      "/": { page: "/" },
      "/NFL": { page: "/NFL" },
      "/NBA": { page: "/NBA" },
      "/NHL": { page: "/NHL" },
      "/WNBA": { page: "/WNBA" },
      "/CFB": { page: "/CFB" },
      "/MLB": { page: "/MLB" },
      "/MCBB": { page: "/MCBB" },
      "/WCBB": { page: "/WCBB" },
    };
  },
};

module.exports = nextConfig;
