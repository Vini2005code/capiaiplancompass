import { z } from 'zod';
export const sections = ['inicio','perfil','produtos','cronograma','consultora','evolucao','scanner','comparador','planejamento','assinatura'] as const;
export type Section = typeof sections[number];
export const panelSearch = z.object({ secao: z.string().default('inicio').catch('inicio'), pagina: z.number().int().default(1).catch(1) });
export const safeSection = (value: string): Section => sections.find(section => section === value) ?? 'inicio';
export const categories = ['Shampoo','Condicionador','Máscara de hidratação','Máscara de nutrição','Máscara de reconstrução','Óleo','Finalizador','Protetor térmico','Outro'] as const;
export const careTypes = ['Hidratação','Nutrição','Reconstrução','Lavagem','Outro cuidado'] as const;
const text = (max: number) => z.string().trim().max(max);
export const profileSchema = z.object({ display_name: text(80).min(1), hair_type: z.enum(['Liso','Ondulado','Cacheado','Crespo']), curl_pattern: text(30), procedures: text(500), heat_tools: text(200), difficulties: text(1000), goal: text(500).min(1), wash_frequency: text(100), care_time: text(100), condition: text(1000) });
export const productSchema = z.object({ id: z.string().uuid().optional(), name: text(120).min(1), brand: text(120), category: z.enum(categories), ingredients: text(4000) });
export const taskSchema = z.object({ title: text(120).min(1), care_type: z.enum(careTypes), scheduled_date: z.iso.date() });
export type ProfileInput = z.infer<typeof profileSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type TaskInput = z.infer<typeof taskSchema>;
export const emptyProfile: ProfileInput = { display_name:'', hair_type:'Ondulado', curl_pattern:'', procedures:'', heat_tools:'', difficulties:'', goal:'', wash_frequency:'', care_time:'', condition:'' };
export function profileProgress(profile: ProfileInput | null) { if (!profile) return 0; const fields = [profile.display_name,profile.hair_type,profile.goal,profile.wash_frequency,profile.care_time,profile.condition]; return Math.round(fields.filter(Boolean).length / fields.length * 100); }
export function dateLabel(date: string) { return new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`)); }
