import { createHmac, timingSafeEqual } from "node:crypto";

export type Variables = Record<string, string | number | boolean>;
export type Attachment = {
  filename: string;
  content: string | Uint8Array;
  content_type?: string;
  content_id?: string;
};
type Body = { html: string; text?: string } | { text: string; html?: string };
type Tag = { name: string; value: string };
export type TemplateSource = Body & { name: string; subject: string };
export type TemplateSummary = {
  id: string;
  name: string;
  version: number;
  variables: string[];
  published: boolean;
  live_version: number | null;
};
export type Template = TemplateSource & Omit<TemplateSummary, "live_version">;
export type Draft = {
  id: string;
  version: number;
  variables: string[];
  published: false;
};
export type TemplateRef = {
  id: string;
  version?: number;
  variables?: Variables;
};
export type Address = string | string[];
export type Message = {
  from: string;
  to: Address;
  cc?: Address;
  bcc?: Address;
  reply_to?: Address;
  tags?: Tag[];
  headers?: Record<string, string>;
  scheduled_at?: string;
  tracking?: { opens?: boolean; clicks?: boolean };
  sensitive?: boolean;
} & (
  | (Body & { subject: string; template?: never })
  | { template: TemplateRef; subject?: never; text?: never; html?: never }
);
export type SendMessage = Message & { attachments?: Attachment[] };
export type SendOptions = { idempotencyKey?: string; signal?: AbortSignal };
export type Receipt = { id: string };
export type Delivery =
  "accepted" | "delivered" | "failed" | "bounced" | "complained";
export type State = Delivery | "queued" | "processing" | "cancelled";
export type Observation = {
  event: "email.opened" | "email.clicked";
  automated: boolean;
  link_index: number | null;
  occurred_at: string;
};
export type Email = Receipt & {
  object: "email";
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  reply_to: string[];
  created_at: string;
  status: State;
  last_event: State | "sent" | "scheduled";
  scheduled_at: string | null;
  last_error: { name: string; message: string } | null;
  tags: Tag[];
  html: null;
  text: null;
  events?:{type:string;occurred_at:string}[];
  observations?: Observation[];
};
export type StatusPage = {
  timeline_truncated: boolean;
  missing: string[];
  data: Array<
    Receipt & {
      status: State;
      created_at: string;
      updated_at: string;
      error: string | null;
      events: Array<Receipt & { type: State; occurred_at: string }>;
    }
  >;
};
export type Connection = {
  valid: true;
  project: Receipt;
  sending_configured: boolean;
  domains: Array<{
    name: string;
    status: string;
    dkim_status: string | null;
    verification_status: string | null;
    checked_at: string | null;
  }>;
  capabilities: Record<string, boolean | number | string[]>;
};
export type Received = {
  workspace_id: string;
  project_id: string;
  mailbox_id: string;
  message_id: string;
  thread_id: string;
  received_at: string;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  reply_to: string | null;
  rfc_message_id: string | null;
  in_reply_to: string | null;
  references: string[];
  content_path: string;
  attachment_count: number;
  attachments: Array<{
    index: number;
    filename: string;
    content_type: string;
    size: number;
    path: string;
  }>;
};
export type Inbound = Received & { text: string | null; html: string | null };
type Base = { email_id: string; project_id: string };
export type WebhookEvent = { id: string; occurred_at: string } & (
  | {
      test: true;
      type: Delivery | "delivery_delayed" | Observation["event"] | "email.received";
      data: Record<string, unknown>;
    }
  | { test?: false; type: Delivery | "delivery_delayed"; data: Base }
  | {
      test?: false;
      type: Observation["event"];
      data: Base & { observed: true; automated: boolean; link_index?: number };
    }
  | { test?: false; type: "email.received"; data: Received }
);

export class EuroMailError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "EuroMailError";
  }
}
export function verifyWebhook(
  raw: string | Uint8Array,
  headers: Headers | Record<string, string>,
  secret: string,
  now = Date.now(),
): WebhookEvent {
  const h = new Headers(headers);
  const stamp = h.get("x-euromail-timestamp") ?? "",
    signature = h.get("x-euromail-signature") ?? "";
  const fail = () =>
    new EuroMailError(
      401,
      "invalid_signature",
      "Invalid or expired webhook signature",
    );
  if (
    !secret ||
    !/^\d{1,12}$/.test(stamp) ||
    !/^v1=[0-9a-f]{64}$/.test(signature) ||
    !Number.isFinite(now) ||
    Math.abs(now / 1000 - Number(stamp)) > 300
  )
    throw fail();
  const computed = createHmac("sha256", secret)
    .update(stamp + ".")
    .update(raw)
    .digest();
  if (!timingSafeEqual(computed, Buffer.from(signature.slice(3), "hex")))
    throw fail();
  const event = JSON.parse(Buffer.from(raw).toString("utf8"));
  if (
    !event?.id ||
    !event.data ||
    !event.type ||
    !event.occurred_at ||
    (h.has("x-euromail-event") && event.id !== h.get("x-euromail-event"))
  )
    throw fail();
  return event as WebhookEvent;
}
export type Options = {
  apiKey?: string;
  automationKey?: string;
  baseUrl?: string;
  managementUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};
function segment(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id))
    throw new EuroMailError(400, "invalid_id", "Invalid resource identifier");
  return id;
}
const templatePath = (id: string) => "/v1/templates/" + segment(id);
const inboxPath = (box: string, id: string) =>
  "/v1/inbound/" + segment(box) + "/" + segment(id);

export type Insights={cancelled:number;accepted_only:number;accepted_recipients:number;messages:number;recipients:number;today:number;daily_limit:number;reputation_state:string;window_days:number;attachment_bytes:number;accepted:number;delivered:number;scheduled:number;failed:number;bounced:number;complained:number;opens:number;clicks:number};
export type ManagementOperation = "list_workspaces" | "list_projects" | "create_project" | "get_usage" | "manage_suppressions" | "list_domains" | "add_domain" | "get_dns_records" | "refresh_domain" | "get_domain_status" | "list_api_keys" | "create_api_key" | "revoke_api_key" | "get_integration_config" | "get_email_status" | "list_recent_emails" | "send_email" | "list_mailbox_messages" | "read_mailbox_message" | "reply_mailbox_message" | "manage_webhooks" | "mailboxes" | "conversation" | "template_studio";
export class EuroMail {
  readonly #options: Options;
  readonly #base: string;
  constructor(options: Options) {
    const url = new URL(options.baseUrl ?? "https://api.euromail.net");
    if (
      url.pathname !== "/" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
        ))
    )
      throw new TypeError("Use an HTTPS API origin or local fixture");
    this.#base = url.origin;
    this.#options = { ...options };
  }
  async #request<T>(
    path: string,
    body?: unknown,
    options: SendOptions = {},
    binary = false,
    method=body===undefined?"GET":"POST",
  ): Promise<T> {
    const management=path.startsWith("/api/management/");
    const key = management || /^\/v1\/(inbound|templates)/.test(path)
      ? this.#options.automationKey
      : this.#options.apiKey;
    if (!key)
      throw new EuroMailError(
        401,
        "missing_key",
        "Configure the credential for this operation",
      );
    const headers = new Headers({ Authorization: "Bearer " + key });
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey !== undefined)
      headers.set("Idempotency-Key", options.idempotencyKey);
    const timeout = AbortSignal.timeout(this.#options.timeoutMs ?? 30000);
    const base = management ? new URL(this.#options.managementUrl ?? "https://app.euromail.net") : new URL(this.#base);
    if(base.username||base.password||base.pathname!=="/"||base.search||base.hash||!(base.protocol==="https:"||base.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(base.hostname)))throw new TypeError("Invalid origin");
    const response = await (this.#options.fetch ?? fetch)(base.origin + path, {
      method,
      headers,
      redirect: "error",
      body: JSON.stringify(body),
      signal: options.signal
        ? AbortSignal.any([timeout, options.signal])
        : timeout,
    });
    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as {
        name?: string;
        message?: string;
      } | null;
      const retry = response.headers.get("retry-after");
      throw new EuroMailError(
        response.status,
        error?.name ?? "http_error",
        error?.message ?? "Request failed",
        retry && /^\d+$/.test(retry) ? Number(retry) : undefined,
      );
    }
    if (binary) return new Uint8Array(await response.arrayBuffer()) as T;
    return (await response.json()) as T;
  }
  connection() {
    return this.#request<Connection>("/connection");
  }
  send(message: SendMessage, options?: SendOptions) {
    const attachments = message.attachments?.map((a) => ({
      ...a,
      content:
        typeof a.content === "string"
          ? a.content
          : Buffer.from(a.content).toString("base64"),
    }));
    return this.#request<Receipt>(
      "/emails",
      { ...message, attachments },
      options,
    );
  }
  batch(
    messages: Array<Message & { attachments?: never }>,
    options?: SendOptions,
  ) {
    return this.#request<{ data: Receipt[] }>(
      "/emails/batch",
      messages,
      options,
    );
  }
  get(id: string) {
    return this.#request<Email>("/emails/" + segment(id));
  }
  list(filter:{before?:string;after?:string;status?:State|"scheduled";limit?:number}={}){
    const query=new URLSearchParams();
    for(const [k,v] of Object.entries(filter))if(v!==undefined)query.set(k,String(v));
    return this.#request<{object:"list";data:Email[];has_more:boolean}>("/emails?"+query);
  }
  schedule(message:SendMessage,at:Date,options?:SendOptions){return this.send({...message,scheduled_at:at.toISOString()},options)}
  update(id:string,changes:{scheduled_at?:string;html?:string;text?:string;subject?:string}){
    return this.#request<Receipt>("/emails/"+segment(id),changes,{},false,"PATCH");
  }
  cancel(id:string){return this.#request<Receipt>("/emails/"+segment(id)+"/cancel",{})}
  usage(){return this.#request<Insights & {remaining_today:number;reset:string;attachment_limits:{files:number;per_file_bytes:number;combined_bytes:number}}>("/v1/usage")}
  metrics(){return this.#request<Insights & {pending:number;delivered_share:number|null}>("/v1/metrics")}
  simulate(outcome:"delivered"|"temporary"|"bounce"|"complaint"|"delayed"){return this.#request<{simulated:true;events:{type:string;simulated:true}[]}>("/v1/simulate",{outcome})}
  async manage<T=unknown>(operation:ManagementOperation,input:Record<string,unknown>={}){
    return (await this.#request<{result:T}>("/api/management/"+segment(operation),input)).result;
  }
  webhooks(projectId:string,options:Record<string,unknown>={operation:"list"}){return this.manage("manage_webhooks",{...options,projectId})}
  suppressions(projectId:string,options:Record<string,unknown>={operation:"list"}){return this.manage("manage_suppressions",{...options,projectId})}
  mailboxes(projectId:string,options:Record<string,unknown>={operation:"list"}){return this.manage("mailboxes",{...options,projectId})}
  conversation(projectId:string,mailboxId:string,options:Record<string,unknown>){return this.manage("conversation",{...options,mailboxId,projectId})}
  reply(projectId:string,mailboxId:string,messageId:string,text:string,requestId:string,confirm:true){return this.manage("reply_mailbox_message",{projectId,mailboxId,messageId,text,requestId,confirm})}
  statuses(ids: string[]) {
    return this.#request<StatusPage>("/emails/status", { ids });
  }
  readonly inbound = {
    get: (box: string, id: string) =>
      this.#request<Inbound>(inboxPath(box, id)),
    attachment: (box: string, id: string, index: number) => {
      if (!Number.isSafeInteger(index) || index < 0)
        throw new EuroMailError(
          400,
          "invalid_index",
          "Invalid attachment index",
        );
      return this.#request<Uint8Array>(
        inboxPath(box, id) + "/attachments/" + index,
        undefined,
        {},
        true,
      );
    },
  };
  readonly templates = {
    list: (options: { cursor?: string; limit?: number } = {}) => {
      const params = new URLSearchParams();
      if (options.cursor) params.set("cursor", options.cursor);
      if (options.limit !== undefined)
        params.set("limit", String(options.limit));
      return this.#request<{
        data: TemplateSummary[];
        next_cursor: string | null;
      }>("/v1/templates?" + params);
    },
    get: (id: string, version?: number) =>
      this.#request<Template>(
        templatePath(id) + (version === undefined ? "" : "?version=" + version),
      ),
    save: (id: string, source: TemplateSource) =>
      this.#request<Draft>(templatePath(id), source),
    publish: (id: string, version: number) =>
      this.#request<Receipt & { published: true; version: number }>(
        templatePath(id) + "/publish",
        { version },
      ),
    preview: (id: string, version: number, variables: Variables = {}) =>
      this.#request<Body & { subject: string }>(templatePath(id) + "/preview", {
        version,
        variables,
      }),
    test: (
      id: string,
      options: {
        version: number;
        variables?: Variables;
        from: string;
        to: string;
        requestId: string;
        confirm: true;
      },
    ) => this.#request<Receipt>(templatePath(id) + "/test", options),
  };
}
