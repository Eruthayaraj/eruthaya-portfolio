export interface Env {
  PORTFOLIO_KV: KVNamespace;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
}

export interface Settings {
  arn: string;
  email: string;
  phone: string;
  whatsapp: string;
}
