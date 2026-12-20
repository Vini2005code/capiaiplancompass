import { queryOptions } from '@tanstack/react-query';
import { getCareData } from './care.functions';
export const careQuery = (page: number) => queryOptions({queryKey:['care',page],queryFn:()=>getCareData({data:{page}}),staleTime:30000});
