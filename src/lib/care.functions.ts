import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { profileSchema, productSchema, taskSchema } from './care';
export const getCareData = createServerFn({ method:'GET' }).middleware([requireSupabaseAuth]).inputValidator((data) => z.object({ page:z.number().int().min(1).max(10000) }).parse(data)).handler(async ({ context, data }) => {
 const offset = (data.page - 1) * 20;
 const [profile,products,tasks,completed] = await Promise.all([
 context.supabase.from('hair_profiles').select('*').eq('user_id',context.userId).maybeSingle(),
 context.supabase.from('products').select('*',{count:'exact'}).eq('user_id',context.userId).order('created_at',{ascending:false}).order('id').range(offset,offset+19),
 context.supabase.from('routine_tasks').select('*',{count:'exact'}).eq('user_id',context.userId).order('scheduled_date',{ascending:false}).order('id').range(offset,offset+19),
 context.supabase.from('routine_tasks').select('id',{count:'exact',head:true}).eq('user_id',context.userId).eq('completed',true),
 ]);
 if (profile.error || products.error || tasks.error || completed.error) { console.error('care read',profile.error,products.error,tasks.error,completed.error); throw new Error('Não foi possível carregar seus cuidados. Tente novamente.'); }
 return {profile:profile.data, products:products.data??[], tasks:tasks.data??[], productCount:products.count??0, taskCount:tasks.count??0, completedCount:completed.count??0};
});
export type CareData = Awaited<ReturnType<typeof getCareData>>;
export const saveProfile = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>profileSchema.parse(data)).handler(async({context,data})=>{
 const result = await context.supabase.from('hair_profiles').upsert({...data,user_id:context.userId,updated_at:new Date().toISOString()});
 if(result.error) { console.error('profile save',result.error); throw new Error('Não foi possível salvar seu perfil. Tente novamente.'); } return {ok:true};
});
export const saveProduct = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>productSchema.parse(data)).handler(async({context,data})=>{
 const {id,...fields}=data;
 const result = id ? await context.supabase.from('products').update(fields).eq('id',id).eq('user_id',context.userId).select('id').single() : await context.supabase.from('products').insert({...fields,user_id:context.userId}).select('id').single();
 if(result.error) { console.error('product save',result.error); throw new Error('Não foi possível salvar o produto. Tente novamente.'); } return {ok:true};
});
export const removeProduct = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>z.object({id:z.string().uuid()}).parse(data)).handler(async({context,data})=>{
 const result=await context.supabase.from('products').delete().eq('id',data.id).eq('user_id',context.userId).select('id').single();
 if(result.error) throw new Error('Não foi possível remover o produto. Tente novamente.'); return {ok:true};
});
export const saveTask = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>taskSchema.parse(data)).handler(async({context,data})=>{
 const result=await context.supabase.from('routine_tasks').insert({...data,user_id:context.userId});
 if(result.error) throw new Error('Não foi possível agendar o cuidado. Tente novamente.'); return {ok:true};
});
export const updateTask = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>z.object({id:z.string().uuid(),completed:z.boolean()}).parse(data)).handler(async({context,data})=>{
 const result=await context.supabase.from('routine_tasks').update({completed:data.completed}).eq('id',data.id).eq('user_id',context.userId).select('id').single();
 if(result.error) throw new Error('Não foi possível atualizar o cuidado. Tente novamente.'); return {ok:true};
});
export const removeTask = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data)=>z.object({id:z.string().uuid()}).parse(data)).handler(async({context,data})=>{
 const result=await context.supabase.from('routine_tasks').delete().eq('id',data.id).eq('user_id',context.userId).select('id').single();
 if(result.error) throw new Error('Não foi possível remover o cuidado. Tente novamente.'); return {ok:true};
});
