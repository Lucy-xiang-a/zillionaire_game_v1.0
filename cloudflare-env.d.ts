declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ZILLIONAIRE_TUNNEL_KEY?: string;
  }
}
