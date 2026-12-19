import { createFileRoute } from '@tanstack/react-router';
import { Header, Pricing, Faq, Footer } from '@/components/capi';
export const Route=createFileRoute('/planos')({head:()=>({meta:[{title:'Planos Essencial e Premium — Capi.ia'},{name:'description',content:'Compare os planos da Capi.ia. Essencial por R$ 37,90/mês e Premium por R$ 59,90/mês, com opções anuais.'},{property:'og:title',content:'Encontre o seu plano — Capi.ia'},{property:'og:description',content:'Um cuidado personalizado para você. Compare o Essencial e o Premium.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Plans});
function Plans(){return <><Header/><main><Pricing/><Faq/></main><Footer/></>}
