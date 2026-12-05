export type DemoRoute = {
	stations: string[];
	lines: string[];
	passages: { stationId: string; elevatorIds: string[] }[];
};

export const DEMO_ROUTES: DemoRoute[] = [
	{
		stations: ["71264", "73626"],
		lines: ["14"],
		passages: [
			{
				stationId: "71264",
				elevatorIds: ["RATP:LiftEquipment:118051-SY-ASC-ASC_1:LOC"],
			},
			{
				stationId: "73626",
				elevatorIds: ["RATP:LiftEquipment:118053-SY-ASC-ASC_8:LOC"],
			},
			{
				stationId: "73626",
				elevatorIds: [
					"RATP:LiftEquipment:136021-SY-ASC-PBS_1:LOC",
					"RATP:LiftEquipment:136021-SY-ASC-PBS_2:LOC",
				],
			},
		],
	},
];
