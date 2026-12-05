const PRIM_PLACES_URL =
	"https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia/places";

type Coord = { lat: string; lon: string };

// Navitia returns the coordinates under the key named by embedded_type.
type PrimPlace = {
	id: string;
	name: string;
	embedded_type: string;
} & Partial<Record<string, { coord?: Coord }>>;

export type Place = {
	id: string;
	name: string;
	type: "station" | "address" | "place";
	location: { lat: number; lon: number };
};

const toType = (embeddedType: string): Place["type"] => {
	if (embeddedType === "stop_area" || embeddedType === "stop_point") {
		return "station";
	}
	if (embeddedType === "address") {
		return "address";
	}
	return "place";
};

export const searchPlaces = async (
	q: string,
	apiKey: string,
): Promise<Place[]> => {
	const url = new URL(PRIM_PLACES_URL);
	url.searchParams.set("q", q);
	url.searchParams.set("count", "10");
	const res = await fetch(url, { headers: { apiKey } });
	if (!res.ok) {
		throw new Error(`PRIM places search failed with ${res.status}`);
	}
	const body = (await res.json()) as { places?: PrimPlace[] };

	return (body.places ?? []).slice(0, 10).flatMap((place) => {
		const coord = place[place.embedded_type]?.coord;
		if (!coord) {
			return [];
		}
		return {
			id: place.id,
			name: place.name,
			type: toType(place.embedded_type),
			location: { lat: Number(coord.lat), lon: Number(coord.lon) },
		};
	});
};
