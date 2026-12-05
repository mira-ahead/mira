export type JourneyElevator = { id: string; name: string };

export type Journey = {
	id: string;
	from: string;
	to: string;
	elevators: JourneyElevator[];
};

export const JOURNEYS: Journey[] = [
	{
		id: "gare-de-lyon-la-defense",
		from: "Gare de Lyon",
		to: "La Défense",
		elevators: [
			{
				id: "RATP:LiftEquipment:136021-SY-ASC-ASC_9:LOC",
				name: "Gare de Lyon - exchange hall",
			},
			{
				id: "RATP:LiftEquipment:118053-SY-ASC-ASC_8:LOC",
				name: "Gare de Lyon - line 14 corridor",
			},
			{
				id: "RATP:LiftEquipment:137029-SY-ASC-ASC01:LOC",
				name: "La Défense - RER A platform",
			},
		],
	},
	{
		id: "gare-de-lyon-nation",
		from: "Gare de Lyon",
		to: "Nation",
		elevators: [
			{
				id: "RATP:LiftEquipment:136021-SY-ASC-PBS_2:LOC",
				name: "Gare de Lyon - exchange hall towards RER A",
			},
			{
				id: "RATP:LiftEquipment:136023-SY-ASC-ASC03:LOC",
				name: "Nation - RER A connection corridor",
			},
		],
	},
	{
		id: "chatelet-nation",
		from: "Châtelet",
		to: "Nation",
		elevators: [
			{
				id: "RATP:LiftEquipment:118051-SY-ASC-ASC_1:LOC",
				name: "Châtelet - platform 1",
			},
			{
				id: "RATP:LiftEquipment:136023-SY-ASC-ASC02:LOC",
				name: "Nation - RER A platform",
			},
		],
	},
	{
		id: "juvisy-la-defense",
		from: "Juvisy",
		to: "La Défense",
		elevators: [
			{
				id: "63cd6c0d-e13d-4375-bfec-3888eaad6f65",
				name: "Juvisy - platforms 50 and 51",
			},
			{
				id: "6dd5d5e8-691e-4557-b5a2-bc073abd9e69",
				name: "Juvisy - Mairie exit",
			},
			{
				id: "e7e30db3-a14b-4411-9e8f-b168e30f1156",
				name: "La Défense - platforms 1 and 3",
			},
		],
	},
];
