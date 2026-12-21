/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  // Production builds are a static export that Flask serves (site and API on one origin).
  // `npm run dev` instead sends /api calls to the local Flask server (`flask run`);
  // Next doesn't allow rewrites together with `output: "export"`, hence the split.
  ...(process.env.NODE_ENV === "development"
    ? {
        async rewrites() {
          return [
            {
              source: "/api/:path*",
              destination: "http://127.0.0.1:5000/api/:path*",
            },
          ];
        },
      }
    : { output: "export" }),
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
