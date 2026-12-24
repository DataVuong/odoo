export type ServiceConnectionStatus = 'up' | 'down';

export interface HealthCheckServiceStatus {
  status: ServiceConnectionStatus;
  latencyMs?: number;
  error?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  timestamp: string;
  services: {
    backend: HealthCheckServiceStatus;
    postgres: HealthCheckServiceStatus;
    redis: HealthCheckServiceStatus;
  };
}
