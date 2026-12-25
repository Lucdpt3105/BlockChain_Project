import { ethers } from "ethers";

export function isLoopbackRpc(url: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
}

export function rpcPollingInterval(url: string): number {
  const configured = process.env.RPC_POLLING_INTERVAL_MS;
  if (configured !== undefined && configured !== "") {
    const value = Number(configured);
    if (!Number.isSafeInteger(value) || value < 1_000 || value > 300_000) {
      throw new Error("RPC_POLLING_INTERVAL_MS must be an integer between 1000 and 300000");
    }
    return value;
  }
  return isLoopbackRpc(url) ? 15_000 : 60_000;
}

function isRateLimit(value: unknown): boolean {
  const message = (value instanceof Error ? value.message : "") + JSON.stringify(value);
  return /too many requests|rate.?limit|throughput|\b429\b/i.test(message);
}

function errorText(value: unknown): string {
  return (value instanceof Error ? value.message : "") + JSON.stringify(value);
}

function isPrunedHistory(value: unknown): boolean {
  return /pruned history|historical (?:data|state|receipts?).*unavailable|missing trie node/i.test(errorText(value));
}

function isUnavailable(value: unknown): boolean {
  return isPrunedHistory(value) || isRateLimit(value) || /\b(?:402|408|500|502|503|504)\b|quota|credit limit|daily.*limit|timeout|timed out|ECONN|ENOTFOUND|EAI_AGAIN|fetch failed|network error/i.test(errorText(value));
}

function isLogRangeLimit(value: unknown): boolean {
  return /block range|range.*(?:limit|large|wide|exceed)|limited to.{0,40}blocks|maximum.{0,40}blocks|too many (?:results|logs)|response size|query returned more/i.test(errorText(value));
}

export function rpcLogBlockRange(): number {
  const value = Number(process.env.RPC_LOG_BLOCK_RANGE || 5000);
  if (!Number.isSafeInteger(value) || value < 1 || value > 50_000) {
    throw new Error("RPC_LOG_BLOCK_RANGE must be an integer between 1 and 50000");
  }
  return value;
}

type RpcOptions = { fallbackUrls?: string[]; chainId?: number };
type Endpoint = { url: string; checked: boolean; retryAfter: number; logRange: number };

function rpcConnection(url: string): ethers.FetchRequest {
  const request = new ethers.FetchRequest(url);
  request.timeout = 15_000;
  return request;
}

// One queue per API process also covers listener and controller requests.
export class ThrottledRpcProvider extends ethers.JsonRpcProvider {
  private pending: Promise<unknown> = Promise.resolve();
  private nextRequest = 0;
  private readonly endpoints: Endpoint[];
  private readonly expectedChainId?: number;

  constructor(url: string, private readonly intervalMs = 350, options: RpcOptions = {}) {
    // Server-side filter IDs belong to one endpoint. Stateless log polling can
    // safely move between providers without losing or reusing a foreign filter ID.
    super(rpcConnection(url), undefined, { batchMaxCount: 1, pollingInterval: rpcPollingInterval(url), polling: Boolean(options.fallbackUrls?.length) });
    this.endpoints = [...new Set([url, ...(options.fallbackUrls || [])])].map(endpoint => {
      if (!["http:", "https:"].includes(new URL(endpoint).protocol)) throw new Error("RPC endpoints must use HTTP(S)");
      return { url: endpoint, checked: false, retryAfter: 0, logRange: rpcLogBlockRange() };
    });
    this.expectedChainId = options.chainId;
    if ((this.endpoints.length > 1 || options.chainId !== undefined) && (!Number.isSafeInteger(options.chainId) || options.chainId! <= 0)) {
      throw new Error("A valid CHAIN_ID is required for RPC fallback");
    }
  }

  private async request(index: number, payload: ethers.JsonRpcPayload | ethers.JsonRpcPayload[]): Promise<ethers.JsonRpcResult[]> {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, this.nextRequest - Date.now())));
    this.nextRequest = Date.now() + this.intervalMs;
    if (index === 0) return super._send(payload);
    const request = rpcConnection(this.endpoints[index].url);
    request.body = JSON.stringify(payload);
    request.setHeader("content-type", "application/json");
    const response = await request.send();
    response.assertOk();
    const result = response.bodyJson;
    return Array.isArray(result) ? result : [result];
  }

  private async sendLogs(index: number, payload: ethers.JsonRpcPayload): Promise<ethers.JsonRpcResult[]> {
    if (!Array.isArray(payload.params)) return this.request(index, payload);
    const filter = payload.params[0];
    // Keep blockHash and symbolic block tags intact. ethers normally resolves
    // numeric bounds before reaching this transport.
    if (!/^0x[0-9a-f]+$/i.test(filter?.fromBlock) || !/^0x[0-9a-f]+$/i.test(filter?.toBlock)) return this.request(index, payload);
    const from = Number(BigInt(filter.fromBlock));
    const to = Number(BigInt(filter.toBlock));
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to < from) return this.request(index, payload);
    const endpoint = this.endpoints[index];
    const logs: unknown[] = [];
    for (let start = from; start <= to;) {
      const end = Math.min(to, start + endpoint.logRange - 1);
      let result;
      try {
        result = await this.request(index, { ...payload, params: [{ ...filter, fromBlock: ethers.toQuantity(start), toBlock: ethers.toQuantity(end) }] });
      } catch (error) {
        if (!isLogRangeLimit(error) || start === end) throw error;
        endpoint.logRange = Math.max(1, Math.floor((end - start + 1) / 2));
        continue;
      }
      if (result.some(item => !("result" in item))) {
        if (!isLogRangeLimit(result) || start === end) return result;
        endpoint.logRange = Math.max(1, Math.floor((end - start + 1) / 2));
        continue;
      }
      if (!Array.isArray(result[0]?.result)) throw new Error("Invalid eth_getLogs response");
      for (const log of result[0].result) logs.push(log);
      start = end + 1;
    }
    return [{ id: payload.id, result: logs }];
  }

  private async sendAvailable(payload: ethers.JsonRpcPayload | ethers.JsonRpcPayload[]): Promise<ethers.JsonRpcResult[]> {
    let lastError: unknown = new Error("All RPC endpoints are temporarily unavailable");
    for (const [index, endpoint] of this.endpoints.entries()) {
      if (endpoint.retryAfter > Date.now()) continue;
      try {
        if (!endpoint.checked && this.expectedChainId !== undefined) {
          const network = await this.request(index, { id: 0, jsonrpc: "2.0", method: "eth_chainId", params: [] });
          if (isUnavailable(network)) throw new Error(errorText(network));
          if (!/^0x[0-9a-f]+$/i.test(network[0]?.result) || BigInt(network[0].result) !== BigInt(this.expectedChainId)) {
            endpoint.retryAfter = Date.now() + 60 * 60_000;
            lastError = new Error(`RPC endpoint ${index + 1} does not match CHAIN_ID`);
            continue;
          }
          endpoint.checked = true;
        }
        const result = !Array.isArray(payload) && payload.method === "eth_getLogs"
          ? await this.sendLogs(index, payload) : await this.request(index, payload);
        const errors = result.filter(item => !("result" in item));
        if (isUnavailable(errors)) throw new Error(errorText(errors));
        return result;
      } catch (error) {
        if (!isUnavailable(error)) throw error;
        lastError = error;
        if (this.endpoints.length > 1) {
          const quota = /\b402\b|quota|credit limit|daily.*limit/i.test(errorText(error));
          // Missing old history does not make the node unusable for current
          // state or recent receipts. Do not disable those reads globally.
          if (!isPrunedHistory(error)) endpoint.retryAfter = Date.now() + (quota ? 60 * 60_000 : 30_000);
          // Only log the endpoint number: URLs may contain private API keys.
          console.warn(`[RPC] Endpoint ${index + 1} unavailable; trying another configured endpoint.`);
        }
      }
    }
    throw lastError;
  }

  override async _send(payload: ethers.JsonRpcPayload | ethers.JsonRpcPayload[]): Promise<ethers.JsonRpcResult[]> {
    const task = this.pending.then(async () => {
      for (let attempt = 0; ; attempt++) {
        try { return await this.sendAvailable(payload); }
        catch (error) {
          if (this.endpoints.length > 1 || !isRateLimit(error) || attempt >= 4) throw error;
          this.nextRequest = Date.now() + 1000 * 2 ** attempt + Math.floor(Math.random() * 250);
        }
      }
    });
    this.pending = task.catch(() => undefined);
    return task;
  }
}
