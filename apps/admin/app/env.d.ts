declare module "cloudflare:workers" {
  export const env: {
    HYPERDRIVE: { connectionString: string };
    BUDGET_EDITOR_KEY?: string;
  };
}
