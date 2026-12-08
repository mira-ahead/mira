import { vi } from "vitest";

// Fixed line data, so the tests do not change when the script regenerates the file.
vi.mock("../src/elevators/station-lines.json", () => ({
	default: {
		lines: {
			"IDFM:C01372": {
				mode: "metro",
				code: "2",
				color: "#0055c8",
				textColor: "#ffffff",
			},
			"IDFM:C01374": {
				mode: "metro",
				code: "4",
				color: "#a0006e",
				textColor: "#ffffff",
			},
		},
		stations: { "71426": ["IDFM:C01372", "IDFM:C01374"] },
	},
}));
