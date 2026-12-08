import { clickhouse } from "../lib/clickhouse";

export const isClickHouseReachable = async () => {
	try {
		const result = await clickhouse.query({
			query: "SELECT 1",
			format: "JSONEachRow",
		});
		await result.json();
		return true;
	} catch (error) {
		console.error("ClickHouse health check failed", error);
		return false;
	}
};
