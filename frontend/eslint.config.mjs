import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  ...next,
  ...typescript,
  { ignores: [".next/**", "node_modules/**", "src/lib/api/schema.d.ts", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  // Images come from the API with access control and are already resized on upload.
  { rules: { "@next/next/no-img-element": "off" } },
];
export default config;
