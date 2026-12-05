// Writes src/station-lines.json: the rail lines serving each IDFM station (zdcid,
// our stationId) with their official colors. The elevator feed has no line id,
// so this joins three Île-de-France Mobilités open datasets:
// arrets-lignes (ODbL) gives stop -> line, relations (Licence Ouverte) gives
// stop -> zdcid, referentiel-des-lignes (ODbL) gives the colors.
// Run again when lines change: node apps/server/scripts/build-station-lines.mjs
import { writeFile } from "node:fs/promises";

const API =
	"https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets";
const MODES = {
	Metro: "metro",
	RapidTransit: "rer",
	LocalTrain: "train",
	Tramway: "tram",
};
const MODE_ORDER = Object.values(MODES);

const exportJson = async (dataset, params) => {
	const url = `${API}/${dataset}/exports/json?${new URLSearchParams(params)}`;
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${dataset}: ${response.status}`);
	return response.json();
};

const [stopLines, relations, colors] = await Promise.all([
	exportJson("arrets-lignes", {
		select: "id,stop_id,shortname,mode",
		where: Object.keys(MODES)
			.map((mode) => `mode="${mode}"`)
			.join(" or "),
	}),
	exportJson("relations", { select: "arrid,zdaid,zdcid" }),
	exportJson("referentiel-des-lignes", {
		select: "id_line,colourweb_hexa,textcolourweb_hexa",
	}),
]);

// arrets-lignes uses "IDFM:<arrid>" or "IDFM:monomodalStopPlace:<zdaid>".
const zdcByStop = new Map();
for (const { arrid, zdaid, zdcid } of relations) {
	if (arrid) zdcByStop.set(`IDFM:${arrid}`, zdcid);
	if (zdaid) zdcByStop.set(`IDFM:monomodalStopPlace:${zdaid}`, zdcid);
}
const colorsById = new Map(
	colors.map((line) => [`IDFM:${line.id_line}`, line]),
);

const lines = {};
const stations = {};
for (const { id, stop_id, shortname, mode } of stopLines) {
	const zdcid = zdcByStop.get(stop_id);
	const color = colorsById.get(id);
	if (!zdcid || !color) continue;
	lines[id] = {
		mode: MODES[mode],
		code: shortname,
		color: `#${color.colourweb_hexa}`,
		textColor: `#${color.textcolourweb_hexa}`,
	};
	stations[zdcid] = [...new Set([...(stations[zdcid] ?? []), id])];
}

const byModeThenCode = (a, b) =>
	MODE_ORDER.indexOf(lines[a].mode) - MODE_ORDER.indexOf(lines[b].mode) ||
	lines[a].code.localeCompare(lines[b].code, "fr", { numeric: true });
const sortedKeys = (object) =>
	Object.fromEntries(
		Object.entries(object).sort(([a], [b]) => a.localeCompare(b)),
	);

await writeFile(
	new URL("../src/station-lines.json", import.meta.url),
	`${JSON.stringify({
		lines: sortedKeys(lines),
		stations: sortedKeys(
			Object.fromEntries(
				Object.entries(stations).map(([zdcid, ids]) => [
					zdcid,
					ids.sort(byModeThenCode),
				]),
			),
		),
	})}\n`,
);
process.stdout.write(
	`${Object.keys(stations).length} stations, ${Object.keys(lines).length} lines\n`,
);
