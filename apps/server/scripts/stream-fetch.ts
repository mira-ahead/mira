// The ingest streams the IDFM export into ClickHouse as a request body. The Worker runtime accepts that,
// Node's fetch (which runs setup:local) wants `duplex: "half"` for it. Load this before the ingest code.
const nodeFetch = globalThis.fetch;

globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
	nodeFetch(
		input,
		init?.body instanceof ReadableStream
			? ({ ...init, duplex: "half" } as RequestInit)
			: init,
	)) as typeof fetch;
