export type DemoRoute = {
	stations: string[];
	lines: string[];
	elevators: { stationId: string; elevatorId: string }[];
};

export const DEMO_ROUTES: DemoRoute[] = [];
