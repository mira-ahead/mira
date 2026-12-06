import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { ScreenHeader } from "@/components/shell/screen-header";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { formatTime } from "@/features/forecast/format";
import { saveJourney } from "@/features/journeys/store";
import { type RoutesQuery, routesQueryOptions } from "./api/get-routes";
import { fewestElevators } from "./dependencies";
import { elevatorMap, RouteStrip, WatchState } from "./route-strip";

export function RoutesScreen({
	query,
	fromName,
	toName,
}: {
	query: RoutesQuery;
	fromName?: string;
	toName?: string;
}) {
	const navigate = useNavigate();
	const {
		data: routes,
		isPending,
		isError,
		isFetching,
		refetch,
	} = useQuery(routesQueryOptions(query));
	const elevators = elevatorMap(
		useQuery(elevatorsQueryOptions).data?.elevators,
	);

	const fewest = fewestElevators(routes ?? []);

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
			<ScreenHeader
				backTo="/plan"
				title="Step-free routes"
				subtitle={fromName && toName ? `${fromName} → ${toName}` : undefined}
			/>
			<div className="grid gap-3 px-4">
				{isPending ? (
					<>
						<Skeleton className="rounded-panel h-40" />
						<Skeleton className="rounded-panel h-40" />
					</>
				) : routes ? (
					routes.length === 0 ? (
						<p className="text-caption text-muted-foreground px-1">
							No step-free route found at this time. Try another time.
						</p>
					) : (
						routes.map((route) => {
							const first = route.steps.find((s) => s.type === "ride");
							const last = route.steps.findLast((s) => s.type === "ride");
							return (
								<article
									key={route.id}
									className="ui-raised rounded-panel grid gap-3 px-5 py-4"
								>
									<p className="flex items-baseline justify-between gap-3">
										<span className="tabular text-[1.25rem] font-semibold">
											{formatTime(route.departAt)} →{" "}
											{formatTime(route.arriveAt)}
										</span>
										<span className="text-caption text-muted-foreground tabular">
											{route.durationMin} min
										</span>
									</p>
									<RouteStrip route={route} elevators={elevators} />
									<WatchState route={route} elevators={elevators} />
									{fewest.has(route.id) ? (
										<p className="text-caption text-brand font-semibold">
											Fewest elevators
										</p>
									) : null}
									<Button
										variant="secondary"
										onClick={() => {
											saveJourney({
												from: {
													id: query.from,
													name: fromName ?? first?.from ?? "",
												},
												to: { id: query.to, name: toName ?? last?.to ?? "" },
												departAt: route.departAt,
												arriveAt: route.arriveAt,
												route,
											});
											void navigate({ to: "/journeys" });
										}}
									>
										Save journey
									</Button>
								</article>
							);
						})
					)
				) : isError ? (
					<div className="grid justify-items-start gap-4 px-1">
						<p role="alert" className="text-caption text-danger">
							We couldn't load the routes.
						</p>
						<Button
							variant="outline"
							disabled={isFetching}
							onClick={() => refetch()}
						>
							Try again
						</Button>
					</div>
				) : null}
			</div>
		</div>
	);
}
