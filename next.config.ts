import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
// Signing in and saved questions
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// The camera check: the program, in exactly the version of components/CameraFeed.tsx, and its models
const vision = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/";
const models = "https://storage.googleapis.com/mediapipe-models/";

/** What the browser may load. Everything else is blocked. */
const csp = [
  "default-src 'self'",
  // Next.js puts small scripts in the page itself, so those stay allowed
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${vision}${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self' ${supabase} ${vision} ${models}${dev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactCompiler: true,
  reactStrictMode: false, // Strict Mode double-mounts effects, breaking SpeechRecognition
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Only this site itself may ask for the camera and the microphone
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
      ],
    },
  ],
};

export default nextConfig;
