import { createClient } from "@clickhouse/client-web";

import { ENV } from "../env.server";

export const clickhouse = createClient({
	url: ENV.CLICKHOUSE_URL,
	username: ENV.CLICKHOUSE_USER,
	password: ENV.CLICKHOUSE_PASSWORD,
	request_timeout: 5000,
});
