import type { ProtocolGateway } from "@/core/ports";
import { filenameFromDisposition } from "@/lib/contentDisposition";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

/** An error response as the `{ message, issues? }` envelope. */
async function toError(res: Response): Promise<ApiError> {
  let message = res.statusText || "Request failed";
  let issues: unknown;
  try {
    const data = (await res.json()) as { message?: string; issues?: unknown } | undefined;
    if (data?.message) message = data.message;
    if (data?.issues) issues = data.issues;
  } catch {
    // Not JSON: keep the status text.
  }
  return new ApiError(res.status, message, issues);
}

export function createProtocolGateway(api: ApiClient): ProtocolGateway {
  return {
    async warnings(eventId) {
      return await unwrap(
        api.events[":eventId"].protocols.warnings.$get({ param: { eventId } }),
      );
    },
    async sampleTemplate() {
      const res = await api.protocols["sample-template"].$get();
      if (!res.ok) throw await toError(res);
      return await res.blob();
    },
    async exportProtocols(eventId, template, options) {
      const res = await api.events[":eventId"].protocols.$post({
        param: { eventId },
        form: { template, options: JSON.stringify(options) },
      });
      if (!res.ok) throw await toError(res);
      return {
        blob: await res.blob(),
        filename:
          filenameFromDisposition(res.headers.get("Content-Disposition")) ?? "протоколи.xlsx",
      };
    },
  };
}
