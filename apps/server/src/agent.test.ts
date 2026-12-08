import { afterEach, describe, expect, it, vi } from "vitest";

import { getElevatorStatus, SYSTEM_PROMPT } from "./agent";

vi.mock("./station-lines.json", () => ({
	default: { lines: {}, stations: {} },
}));

const now = new Date("2026-12-05T12:00:00Z");
const hoursAgo = (hours: number) =>
	Math.floor(now.getTime() / 1000) - hours * 3600;

const row = (overrides: Record<string, unknown>) => ({
	id: "lift-1",
	station_id: "71426",
	station_name: "Gare de Lyon",
	situation: "Quai ligne 1",
	direction: "La Défense",
	lat: 48.84,
	lon: 2.37,
	status: "available",
	reason: null,
	state_since: hoursAgo(5),
	reported_at: hoursAgo(1),
	...overrides,
});

const stubRows = (rows: Record<string, unknown>[]) => {
	const fetchMock = vi.fn(
		async () =>
			new Response(rows.map((r) => `${JSON.stringify(r)}\n`).join("")),
	);
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
};

const run = (input: { station?: string; elevatorId?: string }) => {
	const execute = getElevatorStatus.execute;
	if (!execute) throw new Error("get_elevator_status has no execute");
	return execute(input, {
		toolCallId: "call-1",
		messages: [],
		context: {},
	}) as Promise<{
		elevators?: { id: string; state: string; reason: string | null }[];
		error?: string;
	}>;
};

describe("get_elevator_status", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("returns every elevator of a station with its state and reason", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([
			row({ id: "a", status: "available" }),
			row({ id: "b", status: "notavailable", reason: "liftFailure" }),
			row({ id: "c", station_id: "1", station_name: "Barbès - Rochechouart" }),
		]);

		const result = await run({ station: "Gare de Lyon" });

		expect(result.elevators?.map((e) => [e.id, e.state, e.reason])).toEqual([
			["a", "working", null],
			["b", "out_of_service", "liftFailure"],
		]);
	});

	it("matches a station name ignoring case, accents and punctuation", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([row({ id: "a", station_name: "Barbès - Rochechouart" })]);

		const result = await run({ station: "BARBES rochechouart" });

		expect(result.elevators?.map((e) => e.id)).toEqual(["a"]);
	});

	it("keeps no_recent_data when the report is older than 24 hours", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([row({ id: "stale", reported_at: hoursAgo(30) })]);

		const result = await run({ station: "Gare de Lyon" });

		expect(result.elevators?.[0]?.state).toBe("no_recent_data");
	});

	it("returns no elevator for an unknown station", async () => {
		stubRows([row({})]);

		const result = await run({ station: "Atlantis" });

		expect(result).toEqual({ elevators: [] });
	});

	it("does not match everything when the station name is blank", async () => {
		stubRows([row({})]);

		const result = await run({ station: "  - " });

		expect(result).toEqual({ elevators: [] });
	});

	it("looks up one elevator by id", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubRows([row({ id: "lift-9" })]);

		const result = await run({ elevatorId: "lift-9" });

		expect(result.elevators?.map((e) => e.id)).toEqual(["lift-9"]);
		const [url] = fetchMock.mock.calls[0] as unknown as [string];
		expect(new URL(url).searchParams.get("param_id")).toBe("lift-9");
	});

	it("returns no elevator for an unknown id", async () => {
		stubRows([]);

		expect(await run({ elevatorId: "nope" })).toEqual({ elevators: [] });
	});

	it("asks for a station or an id when given neither", async () => {
		const fetchMock = stubRows([]);

		const result = await run({});

		expect(result.error).toBe("station_or_elevator_id_required");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("SYSTEM_PROMPT", () => {
	it("tells Mira to answer from tools, never to call a no_recent_data elevator working, and to admit an unknown station", () => {
		expect(SYSTEM_PROMPT).toContain("get_elevator_status");
		expect(SYSTEM_PROMPT).toContain("no_recent_data");
		expect(SYSTEM_PROMPT).toContain("I couldn't find that station");
		expect(SYSTEM_PROMPT).toContain("Reported at");
	});
});
