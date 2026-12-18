import { ethers } from "ethers";

function isRateLimit(value: unknown): boolean {
  const message = (value instanceof Error ? value.message : "") + JSON.stringify(value);
  return /too many requests|rate.?limit|throughput|\b429\b/i.test(message);
}

// One queue per API process also covers listener and controller requests.
export class ThrottledRpcProvider extends ethers.JsonRpcProvider {
  private pending: Promise<unknown> = Promise.resolve();
  private nextRequest = 0;

  constructor(url: string, private readonly intervalMs = 350) {
    super(url, undefined, { batchMaxCount: 1, pollingInterval: 15_000 });
  }

  override async _send(payload: ethers.JsonRpcPayload | ethers.JsonRpcPayload[]): Promise<ethers.JsonRpcResult[]> {
    const task = this.pending.then(async () => {
      for (let attempt = 0; ; attempt++) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, this.nextRequest - Date.now())));
        this.nextRequest = Date.now() + this.intervalMs;
        try {
          const result = await super._send(payload);
          // Some gateways return errors without JSON-RPC ids (ethers reports BAD_DATA).
          if (isRateLimit(result)) throw new Error("RPC Too Many Requests");
          return result;
        } catch (error) {
          if (!isRateLimit(error) || attempt >= 4) throw error;
          this.nextRequest = Date.now() + 1000 * 2 ** attempt + Math.floor(Math.random() * 250);
        }
      }
    });
    this.pending = task.catch(() => undefined);
    return task;
  }
}
