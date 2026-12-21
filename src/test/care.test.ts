import { describe, expect, it } from 'vitest';
import { emptyProfile, profileSchema, productSchema, taskSchema, safeSection, profileProgress, dateLabel } from '@/lib/care';
describe('Registros de cuidado capilar',()=>{
 it('guarda os quatro tipos de cabelo relatados',()=>{for(const hair_type of ['Liso','Ondulado','Cacheado','Crespo'])expect(profileSchema.safeParse({...emptyProfile,display_name:'Ana',goal:'Organizar minha rotina',hair_type}).success).toBe(true);});
 it('permite registrar composição ausente sem inventar ingredientes',()=>{expect(productSchema.parse({name:'Minha máscara',brand:'',category:'Máscara de hidratação',ingredients:''}).ingredients).toBe('');});
 it('aceita os três cuidados do cronograma',()=>{for(const care_type of ['Hidratação','Nutrição','Reconstrução'])expect(taskSchema.safeParse({title:'Meu cuidado',care_type,scheduled_date:'2026-12-21'}).success).toBe(true);});
 it('não aceita datas inexistentes nos agendamentos',()=>{expect(taskSchema.safeParse({title:'Hidratação',care_type:'Hidratação',scheduled_date:'2026-02-30'}).success).toBe(false);});
 it('mantém a data do cuidado sem deslocamento de fuso',()=>{expect(dateLabel('2026-12-21')).toContain('21');});
 it('não inventa progresso antes de um perfil existir',()=>{expect(profileProgress(null)).toBe(0);});
 it('mostra todo o progresso somente quando os campos de rotina estão preenchidos',()=>{expect(profileProgress({...emptyProfile,display_name:'Ana',goal:'Hidratar',wash_frequency:'3 vezes por semana',care_time:'20 minutos',condition:'Ressecado'})).toBe(100);});
 it('retorna ao início para uma seção desconhecida',()=>{expect(safeSection('nao-existe')).toBe('inicio');});
});
