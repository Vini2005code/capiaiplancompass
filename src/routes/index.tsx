import { createFileRoute } from '@tanstack/react-router';
import { CareDashboard } from '@/components/care-dashboard';
import { panelSearch, safeSection } from '@/lib/care';
export const Route=createFileRoute('/')({validateSearch:panelSearch,head:()=>({meta:[{title:'Capi.ia — Meu cantinho de cuidado'},{name:'description',content:'Organize seu perfil capilar, seus produtos e sua rotina na Capi.ia.'},{property:'og:title',content:'Capi.ia — Seu cuidado, do seu jeito'},{property:'og:description',content:'Um cantinho só seu para cuidar do cabelo.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:Home});
function Home(){const search=Route.useSearch();return <CareDashboard section={safeSection(search.secao)} page={1}/>;}
