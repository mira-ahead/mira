import { describe, expect, it } from "vitest";

import { announcementOf, searchStateOf } from "./search-state";

const base = {
	q: "gare de lyon",
	typed: "gare de lyon",
	isFetching: false,
	isError: false,
	count: 3,
};

describe("searchStateOf", () => {
	it("stays idle below two characters", () => {
		expect(searchStateOf({ ...base, q: "g", typed: "g" })).toBe("idle");
		expect(searchStateOf({ ...base, q: "", typed: "" })).toBe("idle");
	});

	it("waits while the typed text has not reached the query yet", () => {
		expect(searchStateOf({ ...base, typed: "gare de lyons" })).toBe("typing");
	});

	it("is loading while a request is in flight, even after a failure", () => {
		expect(searchStateOf({ ...base, isFetching: true })).toBe("loading");
		expect(searchStateOf({ ...base, isFetching: true, isError: true })).toBe(
			"loading",
		);
	});

	it("separates a failed lookup from a search with no match", () => {
		expect(searchStateOf({ ...base, isError: true, count: 0 })).toBe("error");
		expect(searchStateOf({ ...base, count: 0 })).toBe("empty");
	});

	it("shows results when places came back", () => {
		expect(searchStateOf(base)).toBe("results");
	});
});

describe("announcementOf", () => {
	it("announces loading, the count and the empty result", () => {
		expect(announcementOf("loading", "gare", 0)).toBe("Searching places…");
		expect(announcementOf("results", "gare", 1)).toBe("1 place found.");
		expect(announcementOf("results", "gare", 3)).toBe("3 places found.");
		expect(announcementOf("empty", "zzz", 0)).toBe("No places match “zzz”.");
	});

	it("leaves the error to its own alert", () => {
		expect(announcementOf("error", "gare", 0)).toBe("");
		expect(announcementOf("idle", "", 0)).toBe("");
		expect(announcementOf("typing", "gare", 0)).toBe("");
	});
});
