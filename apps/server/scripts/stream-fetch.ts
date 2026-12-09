// Node's fetch needs `duplex: "half"` to send the streamed IDFM export; the Worker runtime doesn't.
const nodeFetch = globalThis.fetch;

globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
	nodeFetch(
		input,
		init?.body instanceof ReadableStream
			? ({ ...init, duplex: "half" } as RequestInit)
			: init,
	)) as typeof fetch;
