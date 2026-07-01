export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimitService {
  consume(payload: {
    key: string;
    limit: number;
    windowMs: number;
  }): Promise<RateLimitResult>;
}
