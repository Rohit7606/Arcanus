import vitals from "eslint-config-next/core-web-vitals";
import types from "eslint-config-next/typescript";

const rules = [
  { ignores: [".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
  ...vitals,
  ...types,
];
export default rules;
