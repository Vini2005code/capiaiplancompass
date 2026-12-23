import { infiniteQueryOptions } from "@tanstack/react-query";
import { getConsultantHistory } from "./consultant.functions";
export const consultantHistoryQuery = () =>
  infiniteQueryOptions({
    queryKey: ["consultant-history"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => getConsultantHistory({ data: { page: pageParam } }),
    getNextPageParam: (last, pages) =>
      pages.reduce((count, page) => count + page.exchanges.length, 0) < last.count
        ? pages.length
        : undefined,
    staleTime: 0,
  });
