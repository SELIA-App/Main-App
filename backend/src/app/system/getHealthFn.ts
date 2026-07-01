interface HealthStatus {
  status: "ok";
}

export async function getHealthFn(): Promise<HealthStatus> {
  return {
    status: "ok",
  };
}
