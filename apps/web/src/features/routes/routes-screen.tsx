import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import { toast } from "sonner";

import { ScreenHeader } from "@/components/shell/screen-header";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { formatTime } from "@/features/forecast/format";
import { JourneyItinerary } from "@/features/journeys/journey-screen";
import { saveJourney } from "@/features/journeys/store";
import {
	type Route,
	type RoutesQuery,
	routesQueryOptions,
} from "./api/get-routes";
import { fewestElevators } from "./dependencies";
import { elevatorMap, RouteStrip, WatchState } from "./route-strip";

const timesOf = (route: Route) =>
	`${formatTime(route.departAt)} to ${formatTime(route.arriveAt)}`;

export function RoutesScreen({
	query,
	fromName,
	toName,
	openRouteId,
}: {
	query: RoutesQuery;
	fromName?: string;
	toName?: string;
	openRouteId?: string;
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const canGoBack = useCanGoBack();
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
	const opened = routes?.find((route) => route.id === openRouteId);

	const scroller = useRef<HTMLDivElement>(null);
	const listScroll = useRef(0);
	const detail = useRef<HTMLDivElement>(null);
	const lastOpenedId = useRef<string>(undefined);

	useLayoutEffect(() => {
		if (opened) {
			lastOpenedId.current = opened.id;
			if (scroller.current) scroller.current.scrollTop = 0;
			detail.current?.focus({ preventScroll: true });
			return;
		}
		if (scroller.current) scroller.current.scrollTop = listScroll.current;
		if (lastOpenedId.current) {
			document
				.getElementById(`route-details-${lastOpenedId.current}`)
				?.focus({ preventScroll: true });
			lastOpenedId.current = undefined;
		}
	}, [opened]);

	const openDetails = (route: Route) => {
		listScroll.current = scroller.current?.scrollTop ?? 0;
		void navigate({
			to: "/routes",
			search: { ...query, fromName, toName, route: route.id },
		});
	};

	const closeDetails = () => {
		if (canGoBack) router.history.back();
		else
			void navigate({
				to: "/routes",
				search: { ...query, fromName, toName },
				replace: true,
			});
	};

	const save = (route: Route) => {
		const first = route.steps.find((s) => s.type === "ride");
		const last = route.steps.findLast((s) => s.type === "ride");
		const saved = saveJourney({
			from: { id: query.from, name: fromName ?? first?.from ?? "" },
			to: { id: query.to, name: toName ?? last?.to ?? "" },
			departAt: route.departAt,
			arriveAt: route.arriveAt,
			...("arriveBy" in query ? { arriveBy: query.arriveBy } : {}),
			route,
		});
		toast.success("Journey saved on this device", {
			position: "bottom-center",
		});
		void navigate({
			to: "/journeys/$journeyId",
			params: { journeyId: saved.id },
		});
	};

	const subtitle = fromName && toName ? `${fromName} → ${toName}` : undefined;

	return (
		<div
			ref={scroller}
			className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8"
		>
			{opened ? (
				<section
					ref={detail}
					tabIndex={-1}
					aria-label={`Route details, ${timesOf(opened)}`}
					className="flex flex-1 flex-col outline-none"
				>
					<ScreenHeader
						leading={
							<Button
								variant="outline"
								size="icon"
								aria-label="Back to routes"
								onClick={closeDetails}
							>
								<CaretLeftIcon aria-hidden />
							</Button>
						}
						title="Route details"
						subtitle={subtitle}
					/>
					<JourneyItinerary
						journey={{
							from: {
								id: query.from,
								name: fromName ?? opened.steps[0]?.from ?? "",
							},
							to: {
								id: query.to,
								name: toName ?? opened.steps.at(-1)?.to ?? "",
							},
							departAt: opened.departAt,
							arriveAt: opened.arriveAt,
							route: opened,
						}}
					/>
					<div className="bg-background/95 sticky bottom-0 mt-6 grid px-4 py-3 backdrop-blur">
						<Button
							aria-label={`Save journey, ${timesOf(opened)}`}
							onClick={() => save(opened)}
						>
							Save journey
						</Button>
					</div>
				</section>
			) : null}
			<div hidden={Boolean(opened)}>
				<ScreenHeader
					backTo="/plan"
					title="Step-free routes"
					subtitle={subtitle}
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
								const changes = Math.max(
									0,
									route.steps.filter((step) => step.type === "ride").length - 1,
								);
								return (
									<article
										key={route.id}
										className="ui-raised rounded-panel grid gap-3 px-5 py-4"
									>
										<p className="flex flex-wrap items-baseline justify-between gap-x-2">
											<span className="tabular text-[1.25rem] font-semibold">
												Arrive {formatTime(route.arriveAt)}
											</span>
											<span className="text-caption text-muted-foreground tabular">
												{route.durationMin} min
											</span>
										</p>
										<p className="text-muted-foreground -mt-2 text-[15px]">
											Leave {formatTime(route.departAt)} ·{" "}
											{changes === 0
												? "Direct"
												: changes === 1
													? "1 change"
													: `${changes} changes`}
										</p>
										<RouteStrip route={route} elevators={elevators} />
										<WatchState route={route} elevators={elevators} />
										{fewest.has(route.id) && !route.elevatorFree ? (
											<p className="text-caption text-brand font-semibold">
												Fewest elevators
											</p>
										) : null}
										<div className="grid grid-cols-2 gap-2">
											<Button
												variant="secondary"
												className="px-1"
												aria-label={`Save journey, ${timesOf(route)}`}
												onClick={() => save(route)}
											>
												Save journey
											</Button>
											<Button
												id={`route-details-${route.id}`}
												variant="ghost"
												className="px-1"
												aria-label={`View details, ${timesOf(route)}`}
												onClick={() => openDetails(route)}
											>
												Details
											</Button>
										</div>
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
		</div>
	);
}
