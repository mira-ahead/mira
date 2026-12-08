import { ENV } from "../env.server";

const IDFM_EXPORT_URL =
	"https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/etat-des-ascenseurs/exports/jsonl";
const INSERT_QUERY =
	"INSERT INTO lift_status_raw (payload) FORMAT JSONAsString";
export const PARIS_HOURS = new Set([9, 14, 20]);
const MIN_EXPECTED_LIFTS = 500;

export const parisHour = (timestamp: number) =>
	Number(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: "Europe/Paris",
			hour: "numeric",
			hourCycle: "h23",
		}).format(timestamp),
	);

const writtenRows = (response: Response) => {
	const summary = response.headers.get("X-ClickHouse-Summary");
	if (!summary) {
		throw new Error("ClickHouse response has no X-ClickHouse-Summary header");
	}
	const { written_rows } = JSON.parse(summary) as { written_rows?: string };
	return Number(written_rows ?? 0);
};

const ingestCredentials = () => {
	const { IDFM_API_KEY, CLICKHOUSE_INGEST_USER, CLICKHOUSE_INGEST_PASSWORD } =
		ENV;
	if (!(IDFM_API_KEY && CLICKHOUSE_INGEST_USER && CLICKHOUSE_INGEST_PASSWORD)) {
		throw new Error(
			"Ingest needs IDFM_API_KEY, CLICKHOUSE_INGEST_USER and CLICKHOUSE_INGEST_PASSWORD",
		);
	}
	return {
		idfmKey: IDFM_API_KEY,
		user: CLICKHOUSE_INGEST_USER,
		password: CLICKHOUSE_INGEST_PASSWORD,
	};
};

export const collect = async () => {
	const credentials = ingestCredentials();
	const idfm = await fetch(IDFM_EXPORT_URL, {
		headers: { Authorization: `Apikey ${credentials.idfmKey}` },
	});
	if (!idfm.ok || !idfm.body) {
		throw new Error(`IDFM export failed with status ${idfm.status}`);
	}

	const insertUrl = new URL(ENV.CLICKHOUSE_URL);
	insertUrl.searchParams.set("query", INSERT_QUERY);
	insertUrl.searchParams.set("wait_end_of_query", "1");

	const insert = await fetch(insertUrl, {
		method: "POST",
		headers: {
			"X-ClickHouse-User": credentials.user,
			"X-ClickHouse-Key": credentials.password,
		},
		body: idfm.body,
	});
	if (!insert.ok) {
		const detail = (await insert.text()).slice(0, 300);
		throw new Error(
			`ClickHouse insert failed with status ${insert.status}: ${detail}`,
		);
	}

	const lifts = writtenRows(insert);
	if (lifts < MIN_EXPECTED_LIFTS) {
		throw new Error(
			`IDFM export gave ${lifts} lifts, expected at least ${MIN_EXPECTED_LIFTS}: check IDFM_API_KEY`,
		);
	}
	console.info(`Inserted ${lifts} lift statuses`);
};
